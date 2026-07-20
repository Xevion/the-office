import { getEpisodeBySlug } from '~~/server/utils/data';

export default defineEventHandler((event) => {
  const detail = getEpisodeBySlug(getRouterParam(event, 'slug') ?? '');
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'Episode not found' });
  return detail;
});
