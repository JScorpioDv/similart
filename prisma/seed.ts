import { Difficulty, PrismaClient } from '@prisma/client';
import { extractPalette } from './extract-palette';

const prisma = new PrismaClient();

// simple flat icons (Twemoji, CC-BY 4.0) — easy shapes to trace by hand for the MVP
const images: { url: string; difficulty: Difficulty; tags: string[] }[] = [
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f34e.svg',
    difficulty: Difficulty.EASY,
    tags: ['fruta', 'comida'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/2b50.svg',
    difficulty: Difficulty.EASY,
    tags: ['estrella', 'cielo'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/2600.svg',
    difficulty: Difficulty.EASY,
    tags: ['sol', 'cielo'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f3e0.svg',
    difficulty: Difficulty.MEDIUM,
    tags: ['casa', 'edificio'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f431.svg',
    difficulty: Difficulty.MEDIUM,
    tags: ['gato', 'animal'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f333.svg',
    difficulty: Difficulty.MEDIUM,
    tags: ['arbol', 'naturaleza'],
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f41f.svg',
    difficulty: Difficulty.HARD,
    tags: ['pez', 'animal'],
  },
];

async function main() {
  await prisma.image.deleteMany();
  for (const image of images) {
    const palette = await extractPalette(image.url);
    await prisma.image.create({ data: { ...image, palette } });
    console.log(`${image.url} -> ${palette.join(', ')}`);
  }
  console.log(`Seeded ${images.length} images.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
