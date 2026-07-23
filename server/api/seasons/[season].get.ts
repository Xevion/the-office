import { office } from '~~/server/utils/office';

export default defineEventHandler((event) => {
  const season = office().season(Number(getRouterParam(event, 'season')));
  if (!season) throw createError({ statusCode: 404, statusMessage: 'Season not found' });
  return season;
});
