import { office } from '~~/server/utils/office';

export default defineEventHandler((event) => {
  const detail = office()
    .episodeBySlug(getRouterParam(event, 'slug') ?? '')
    ?.detail();
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'Episode not found' });
  return detail;
});
