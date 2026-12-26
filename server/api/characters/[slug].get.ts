import { office } from '~~/server/utils/office';

export default defineEventHandler((event) => {
  const detail = office()
    .character(getRouterParam(event, 'slug') ?? '')
    ?.detail();
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'Character not found' });
  return detail;
});
