import { getCharacter } from '~~/server/utils/data';

export default defineEventHandler((event) => {
  const detail = getCharacter(getRouterParam(event, 'slug') ?? '');
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'Character not found' });
  return detail;
});
