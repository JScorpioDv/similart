import { PrismaClient } from '@prisma/client';
import { extractPalette } from './extract-palette';

const prisma = new PrismaClient();

// re-extracts and updates only the `palette` column of existing Image rows —
// unlike seed.ts, this never deletes/recreates rows, so Room.imageId references stay valid
async function main() {
  const images = await prisma.image.findMany();
  for (const image of images) {
    const palette = await extractPalette(image.url);
    await prisma.image.update({ where: { id: image.id }, data: { palette } });
    console.log(`${image.url} -> ${palette.join(', ')}`);
  }
  console.log(`Repaletted ${images.length} images.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
