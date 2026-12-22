const multer = require('multer');
const sharp = require('sharp');

const maxPhotos = 8;
const maxUploadBytes = 10 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {files: maxPhotos, fileSize: maxUploadBytes, fields: 1, fieldSize: 16384, parts: maxPhotos + 1},
}).array('photos', maxPhotos);

function badRequest(message, status = 400) {
  return Object.assign(new Error(message), {status});
}

function parsePhotos(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  if (Number(req.get('Content-Length')) > maxUploadBytes + 65536) {
    return next(badRequest('Choose up to 8 photos totaling 10 MB or less.', 413));
  }
  upload(req, res, error => {
    if (error) return next(error);
    try {
      req.body = JSON.parse(req.body.memory);
      if ((req.files || []).reduce((total, file) => total + file.size, 0) > maxUploadBytes) {
        throw badRequest('Choose photos totaling 10 MB or less.', 413);
      }
      next();
    } catch (error) {
      next(error.status ? error : badRequest('Photo details must contain valid JSON.'));
    }
  });
}

async function preparePhotos(files = [], session = false) {
  const photos = [];
  for (const file of files) {
    let converted;
    try {
      const image = sharp(file.buffer, {limitInputPixels: session ? 16000000 : 60000000, animated: false});
      const metadata = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1) {
        throw new Error('Unsupported image');
      }
      // Auto-orient before removing metadata, including GPS/EXIF. Originals stay on the user's device.
      converted = await image.rotate().resize({width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true})
        .webp({quality: 86}).toBuffer({resolveWithObject: true});
    } catch {
      if(session) throw badRequest('Use a still JPG, PNG or WebP up to 16 megapixels.');
      throw badRequest('One of these files is not a supported photo. Choose a still JPG, PNG or WebP image up to 60 megapixels.');
    }
    const thumbnail = await sharp(converted.data).resize({width: 720, height: 720, fit: 'inside', withoutEnlargement: true})
      .webp({quality: 80}).toBuffer();
    photos.push({data: converted.data, thumbnail, width: converted.info.width, height: converted.info.height});
  }
  return photos;
}

module.exports = {parsePhotos, preparePhotos, maxPhotos, maxUploadBytes, badRequest};

