import { office } from '~~/server/utils/office';

export default defineEventHandler(() =>
  office()
    .seasons()
    .map(({ seasonNumber }) => office().season(seasonNumber)!),
);
