// Fluxo principal contra um PostgreSQL de verdade: migrations, repositórios
// Prisma e rotas juntos. Roda com "npm run test:e2e".
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '@infrastructure/database/prisma/client';
import { createApp } from '@main/app';
import { envSchema } from '@main/config/env-schema';
import { makeProductionDependencies } from '@main/dependencies';

const app = createApp(makeProductionDependencies(envSchema.parse(process.env)));

// E-mail único por execução: o teste não depende do banco estar vazio
const credentials = {
  email: `e2e-${randomUUID()}@pokemon.test`,
  password: 'pikachu123',
};

describe('E2E: register → login → catch → list', () => {
  let trainerId: number;
  let auth: { Authorization: string };
  let refreshToken: string;

  afterAll(async () => {
    // Remove só o que este teste criou (capturas e tokens saem em cascata)
    await prisma.trainer.deleteMany({ where: { email: credentials.email } });
    await prisma.$disconnect();
  });

  it('cadastra o treinador com a senha em hash', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Ash Ketchum', ...credentials });

    expect(response.status).toBe(201);
    trainerId = response.body.data.id;
    const row = await prisma.trainer.findUniqueOrThrow({
      where: { id: trainerId },
    });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('recusa o e-mail repetido', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Outro Ash', ...credentials });

    expect(response.status).toBe(409);
  });

  it('faz login e recebe os tokens', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send(credentials);

    expect(response.status).toBe(200);
    auth = { Authorization: `Bearer ${response.body.data.accessToken}` };
    refreshToken = response.body.data.refreshToken;
  });

  it('respeita o limite de 6 com capturas simultâneas', async () => {
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app)
          .post('/api/v1/me/team/catch')
          .set(auth)
          .send({ name: 'bulbasaur' }),
      ),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 201, 201, 201, 201, 201, 409, 409]);
  });

  it('lista o time e solta um Pokémon', async () => {
    const team = await request(app).get('/api/v1/me/team').set(auth);

    expect(team.status).toBe(200);
    expect(team.body.data).toHaveLength(6);

    const release = await request(app)
      .delete(`/api/v1/me/team/${team.body.data[0].id}`)
      .set(auth);
    const after = await request(app).get('/api/v1/me/team').set(auth);

    expect(release.status).toBe(204);
    expect(after.body.data).toHaveLength(5);
  });

  it('lista os treinadores', async () => {
    const response = await request(app).get('/api/v1/trainers').set(auth);

    expect(response.status).toBe(200);
    expect(response.body.data).toContainEqual(
      expect.objectContaining({ id: trainerId, email: credentials.email }),
    );
  });

  it('aceita cada refresh token uma única vez', async () => {
    const attempt = () =>
      request(app).post('/api/v1/auth/refresh').send({ refreshToken });

    const responses = await Promise.all([attempt(), attempt(), attempt()]);

    const accepted = responses.filter((response) => response.status === 200);
    expect(accepted).toHaveLength(1);
  });
});
