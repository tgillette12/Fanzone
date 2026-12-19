import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { createFanZoneStore, FanZoneError } from '../../db/fanzone.js';
import {
  matchupSchema,
  predictionSchema,
  scoreSchema,
} from '../../lib/fanzone-rules.js';

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new FanZoneError(
      400,
      parsed.error.issues[0]?.message ?? 'Invalid input.',
    );
  return parsed.data;
}
const routes: FastifyPluginAsync = async (fastify) => {
  const store = createFanZoneStore((error) => fastify.log.error(error));
  fastify.addHook('onClose', async () => {
    await store.close();
  });
  const auth = { preHandler: [fastify.mustbeauthenticated] };
  const admin = {
    preHandler: [fastify.mustbeauthenticated, fastify.mustbeadmin],
  };
  fastify.get('/overview', auth, async (req) => store.overview(req.user.id));
  fastify.post('/matchups', admin, async (req, reply) => {
    const id = await store.create(parse(matchupSchema, req.body));
    return reply.code(201).send({ id });
  });
  fastify.patch<{ Params: { id: string } }>(
    '/matchups/:id',
    admin,
    async (req) => {
      await store.edit(req.params.id, parse(matchupSchema, req.body));
      return { message: 'Matchup updated.' };
    },
  );
  fastify.put<{ Params: { id: string } }>(
    '/matchups/:id/prediction',
    auth,
    async (req) => {
      await store.predict(
        req.params.id,
        req.user.id,
        parse(predictionSchema, req.body),
      );
      return { message: 'Prediction saved.' };
    },
  );
  fastify.put<{ Params: { id: string } }>(
    '/matchups/:id/result',
    admin,
    async (req) => {
      await store.settle(req.params.id, parse(scoreSchema, req.body));
      return { message: 'Matchup finalized.' };
    },
  );
};
export default routes;
