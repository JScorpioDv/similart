import { Injectable } from '@nestjs/common';
import pixelmatch from 'pixelmatch';
import sharp from 'sharp';
import {
  SIMILARITY_COMPARISON_SIZE as COMPARISON_SIZE,
  SIMILARITY_THRESHOLD,
  computeSimilarityScore,
} from '@similart/shared-types';

const DATA_URL_PREFIX = /^data:image\/\w+;base64,/;

@Injectable()
export class SimilarityService {
  async compare(referenceImageUrl: string, canvasDataUrl: string): Promise<number> {
    const [referencePixels, canvasPixels] = await Promise.all([
      this.fetchImageBuffer(referenceImageUrl).then((buffer) => this.toComparablePixels(buffer)),
      this.toComparablePixels(this.decodeCanvasBuffer(canvasDataUrl)),
    ]);

    const totalPixels = COMPARISON_SIZE * COMPARISON_SIZE;
    const diffPixels = pixelmatch(
      referencePixels,
      canvasPixels,
      null,
      COMPARISON_SIZE,
      COMPARISON_SIZE,
      { threshold: SIMILARITY_THRESHOLD },
    );

    return computeSimilarityScore(diffPixels, totalPixels);
  }

  private async fetchImageBuffer(url: string): Promise<Buffer> {
    const response = await fetch(url);
    return Buffer.from(await response.arrayBuffer());
  }

  private decodeCanvasBuffer(dataUrl: string): Buffer {
    return Buffer.from(dataUrl.replace(DATA_URL_PREFIX, ''), 'base64');
  }

  // resize to a fixed box + flatten transparency to white so a sparse pencil
  // drawing on a blank canvas compares fairly against a filled reference icon
  private toComparablePixels(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
      .resize(COMPARISON_SIZE, COMPARISON_SIZE, { fit: 'fill' })
      .flatten({ background: '#ffffff' })
      .ensureAlpha()
      .raw()
      .toBuffer();
  }
}
