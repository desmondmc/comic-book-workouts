// Generates a comic book image for a Hevy workout using the OpenAI Images API.
const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('./config');

const IMAGES_DIR = path.join(__dirname, '..', 'data', 'images');

function formatSet(set) {
  const parts = [];
  if (set.weight_kg != null && set.reps != null) parts.push(`${set.weight_kg}kg x ${set.reps}`);
  else if (set.reps != null) parts.push(`${set.reps} reps`);
  if (set.distance_meters != null) parts.push(`${set.distance_meters}m`);
  if (set.duration_seconds != null) parts.push(`${set.duration_seconds}s`);
  return parts.join(' ');
}

function describeWorkout(workout) {
  const lines = [`Workout: "${workout.title || 'Untitled workout'}"`];
  if (workout.start_time && workout.end_time) {
    const minutes = Math.round((new Date(workout.end_time) - new Date(workout.start_time)) / 60000);
    if (minutes > 0) lines.push(`Duration: ${minutes} minutes`);
  }
  for (const ex of (workout.exercises || []).slice(0, 8)) {
    const sets = (ex.sets || []).map(formatSet).filter(Boolean);
    lines.push(`- ${ex.title}${sets.length ? `: ${sets.join(', ')}` : ''}`);
  }
  return lines.join('\n');
}

function buildPrompt(workout) {
  const characters = [
    'grey alien',
    'man',
    'male chimp',
    'gorilla',
    'orangutan',
    'baboon',
    'raccoon',
    'red fox',
    'black bear',
    'frog',
    'octopus',
    'Mexican folk-art skeleton',
    'La Catrina',
    'mummy',
    'vampire',
    'werewolf',
    'ghost',
    'goblin',
    'cyclops',
    'minotaur',
    'swamp creature',
    'mothman',
    'retro robot',
    'astronaut',
    'medieval knight',
    'cowboy',
    'pirate',
    'circus strongman',
    'detective',
    'masked wrestler',
    'mad scientist',
    'garden gnome',
    'sentient mushroom',
  ];

  const randomCharacter = characters[Math.floor(Math.random() * characters.length)];
  return [
    'Create a image in a classic 1960s superhero comic style:',
    'it can be a guy at the gym or not. Use the workout for inspiration or not',
    `make it the focus on a single male character. The character can be a ${randomCharacter}.`,
    'If you feel like it incorporate Día de Muertos art.',
    'There should be no comic book text in the image, unless it is part of the scene',
    describeWorkout(workout),
  ].join('\n');
}

/**
 * Generates a JPEG image and saves it as data/images/<workoutId>.jpg.
 * Returns { filePath, buffer, url } where url is the path this app serves it from.
 */
async function generateWorkoutComic(workoutId, workout) {
  if (!config.openai.apiKey) throw new Error('OPENAI_API_KEY is not configured');

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openai.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.openai.imageModel,
      prompt: buildPrompt(workout),
      size: config.openai.imageSize,
      output_format: 'jpeg', // Hevy's image upload endpoint takes image/jpeg
      n: 1,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`OpenAI image generation failed (${res.status}): ${body.error?.message || JSON.stringify(body)}`);
  }

  const image = body.data?.[0];
  let buffer;
  if (image?.b64_json) {
    buffer = Buffer.from(image.b64_json, 'base64');
  } else if (image?.url) {
    const imgRes = await fetch(image.url);
    if (!imgRes.ok) throw new Error(`Downloading generated image failed (${imgRes.status})`);
    buffer = Buffer.from(await imgRes.arrayBuffer());
  } else {
    throw new Error('OpenAI response contained no image');
  }

  await fs.mkdir(IMAGES_DIR, { recursive: true });
  const fileName = `${workoutId.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`;
  const filePath = path.join(IMAGES_DIR, fileName);
  await fs.writeFile(filePath, buffer);

  return { filePath, buffer, url: `/images/${fileName}` };
}

module.exports = { generateWorkoutComic, IMAGES_DIR };
