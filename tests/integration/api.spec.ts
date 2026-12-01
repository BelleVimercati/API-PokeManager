import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { Role } from '@domain/entities/Role';
import { InMemoryPokemonRepository } from '@infrastructure/database/in-memory/InMemoryPokemonRepository';
import { InMemoryRefreshTokenRepository } from '@infrastructure/database/in-memory/InMemoryRefreshTokenRepository';
import { InMemoryTrainerRepository } from '@infrastructure/database/in-memory/InMemoryTrainerRepository';
import { SecurityConfig } from '@infrastructure/http/middlewares/security';
import { Argon2PasswordHasher } from '@infrastructure/providers/argon2-password-hasher';
import { InMemoryPokemonGateway } from '@infrastructure/providers/in-memory-pokemon-gateway';
import { JwtTokenService } from '@infrastructure/providers/jwt-token-service';
import { createApp } from '@main/app';

const SECRET = 's'.repeat(32);
const PASSWORD = 'pikachu123';

function buildApp(security: Partial<SecurityConfig> = {}) {
  const trainers = new InMemoryTrainerRepository();
  const app = createApp({
    trainerRepository: trainers,
    pokemonRepository: new InMemoryPokemonRepository(),
    refreshTokenRepository: new InMemoryRefreshTokenRepository(),
    pokeApiGateway: new InMemoryPokemonGateway(),
    passwordHasher: new Argon2PasswordHasher(),
    tokenService: new JwtTokenService(SECRET, 900),
    refreshTokenTtlDays: 7,
    security: {
      isProduction: false,
      corsOrigins: ['http://localhost:3000'],
      rateLimitWindowMinutes: 15,
      rateLimitMax: 1000,
      authRateLimitMax: 1000,
      trustProxyHops: 0,
      ...security,
    },
  });
  return { app, trainers };
}

describe('API', () => {
  let app: ReturnType<typeof buildApp>['app'];
  let trainers: InMemoryTrainerRepository;

  beforeEach(() => {
    ({ app, trainers } = buildApp());
  });

  // Cadastra, ajusta o papel e faz login
  async function signIn(name: string, role: Role = 'TRAINER') {
    const email = `${name}@pokemon.com`;
    const created = await request(app)
      .post('/api/v1/auth/register')
      .send({ name, email, password: PASSWORD });
    const id: number = created.body.data.id;
    await trainers.updateRole(id, role);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD });
    const auth = { Authorization: `Bearer ${login.body.data.accessToken}` };
    return { id, email, auth, refreshToken: login.body.data.refreshToken };
  }

  const catchPokemon = (auth: object, body: object = { name: 'bulbasaur' }) =>
    request(app)
      .post('/api/v1/me/team/catch')
      .set(auth as Record<string, string>)
      .send(body);

  describe('cadastro e login', () => {
    it('ignora o papel enviado pelo cliente', async () => {
      const response = await request(app).post('/api/v1/auth/register').send({
        name: 'Gary',
        email: 'GARY@pokemon.com',
        password: PASSWORD,
        role: 'ADMIN',
      });

      expect(response.status).toBe(201);
      expect(response.body.data.role).toBe('TRAINER');
      expect(response.body.data.email).toBe('gary@pokemon.com');
    });

    it('rejeita senha curta', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Gary', email: 'gary@pokemon.com', password: '123' });

      expect(response.status).toBe(400);
    });

    it('nunca devolve a senha nem o hash', async () => {
      const ash = await signIn('ash', 'ADMIN');
      const responses = await Promise.all([
        request(app)
          .post('/api/v1/auth/login')
          .send({ email: ash.email, password: PASSWORD }),
        request(app).get('/api/v1/trainers').set(ash.auth),
        request(app).get(`/api/v1/trainers/${ash.id}`).set(ash.auth),
        request(app)
          .put(`/api/v1/trainers/${ash.id}`)
          .set(ash.auth)
          .send({ name: 'Ash K' }),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(200);
        expect(response.text).not.toMatch(/password|argon2|tokenHash/i);
      }
    });
  });

  describe('autenticação JWT', () => {
    it.each([
      ['sem cabeçalho', undefined],
      ['sem o prefixo Bearer', 'abc.def.ghi'],
      ['com token malformado', 'Bearer abc'],
      [
        'com assinatura de outro segredo',
        `Bearer ${new JwtTokenService('o'.repeat(32), 900).signAccessToken(1)}`,
      ],
      [
        'com algoritmo none',
        `Bearer ${jwt.sign({ sub: '1' }, null, { algorithm: 'none' })}`,
      ],
      [
        'com token expirado',
        `Bearer ${new JwtTokenService(SECRET, -10).signAccessToken(1)}`,
      ],
    ])('responde 401 %s', async (_name, header) => {
      await signIn('ash');
      const call = request(app).get('/api/v1/me/team');
      if (header) call.set('Authorization', header);

      expect((await call).status).toBe(401);
    });
  });

  describe('time do treinador autenticado', () => {
    it('usa o id do token, ignorando o que vier no corpo', async () => {
      const ash = await signIn('ash');
      const misty = await signIn('misty');

      const response = await catchPokemon(ash.auth, {
        name: 'bulbasaur',
        trainerId: misty.id,
      });

      expect(response.status).toBe(201);
      expect(response.body.data.trainerId).toBe(ash.id);
    });

    it('só o dono solta o próprio Pokémon', async () => {
      const ash = await signIn('ash');
      const misty = await signIn('misty', 'ADMIN');
      const captureId = (await catchPokemon(ash.auth)).body.data.id;
      const url = `/api/v1/me/team/${captureId}`;

      expect((await request(app).delete(url)).status).toBe(401);
      expect((await request(app).delete(url).set(misty.auth)).status).toBe(404);
      expect((await request(app).delete(url).set(ash.auth)).status).toBe(204);
    });

    it('não expõe mais as rotas antigas sem dono', async () => {
      const ash = await signIn('ash');

      const response = await request(app)
        .post(`/api/v1/trainers/${ash.id}/captures`)
        .set(ash.auth)
        .send({ name: 'bulbasaur' });

      expect(response.status).toBe(404);
    });
  });

  describe('privacidade e perfil', () => {
    it('mostra o e-mail só para o dono e a liderança', async () => {
      const ash = await signIn('ash');
      const misty = await signIn('misty');
      const brock = await signIn('brock', 'GYM_LEADER');
      const url = `/api/v1/trainers/${ash.id}`;

      const other = await request(app).get(url).set(misty.auth);
      const staff = await request(app).get(url).set(brock.auth);

      expect(other.body.data).not.toHaveProperty('email');
      expect(staff.body.data.email).toBe(ash.email);
    });

    it('não deixa alterar o perfil de outro treinador', async () => {
      const ash = await signIn('ash');
      const misty = await signIn('misty');

      const response = await request(app)
        .put(`/api/v1/trainers/${ash.id}`)
        .set(misty.auth)
        .send({ email: 'invasao@pokemon.com' });

      expect(response.status).toBe(403);
    });
  });

  describe('RBAC: PATCH /trainers/:id/role', () => {
    const changeRole = (auth: Record<string, string>, id: number, role: Role) =>
      request(app)
        .patch(`/api/v1/trainers/${id}/role`)
        .set(auth)
        .send({ role });

    it('responde 403 para um treinador comum', async () => {
      const ash = await signIn('ash');
      const misty = await signIn('misty');

      const response = await changeRole(ash.auth, misty.id, 'GYM_LEADER');

      expect(response.status).toBe(403);
    });

    it('permite ao GYM_LEADER promover um treinador', async () => {
      const brock = await signIn('brock', 'GYM_LEADER');
      const misty = await signIn('misty');

      const response = await changeRole(brock.auth, misty.id, 'GYM_LEADER');

      expect(response.status).toBe(200);
      expect(response.body.data.role).toBe('GYM_LEADER');
      // As sessões antigas do treinador alterado são encerradas
      const refresh = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: misty.refreshToken });
      expect(refresh.status).toBe(401);
    });

    it('impede o GYM_LEADER de conceder ou remover ADMIN', async () => {
      const brock = await signIn('brock', 'GYM_LEADER');
      const misty = await signIn('misty');
      const oak = await signIn('oak', 'ADMIN');

      const grant = await changeRole(brock.auth, misty.id, 'ADMIN');
      const remove = await changeRole(brock.auth, oak.id, 'TRAINER');

      expect(grant.status).toBe(403);
      expect(remove.status).toBe(403);
    });

    it('impede alterar o próprio papel', async () => {
      const oak = await signIn('oak', 'ADMIN');

      expect((await changeRole(oak.auth, oak.id, 'TRAINER')).status).toBe(403);
    });

    it('aplica o rebaixamento mesmo com o token antigo', async () => {
      const oak = await signIn('oak', 'ADMIN');
      const brock = await signIn('brock', 'GYM_LEADER');
      const misty = await signIn('misty');

      await changeRole(oak.auth, brock.id, 'TRAINER');
      const response = await changeRole(brock.auth, misty.id, 'GYM_LEADER');

      expect(response.status).toBe(403);
    });

    it('responde 404 e 400 para alvo e papel inválidos', async () => {
      const oak = await signIn('oak', 'ADMIN');

      expect((await changeRole(oak.auth, 999, 'TRAINER')).status).toBe(404);
      expect((await changeRole(oak.auth, 999, 'REI' as Role)).status).toBe(400);
    });
  });

  describe('hardening', () => {
    it('envia os cabeçalhos do Helmet', async () => {
      const response = await request(app).get('/api/v1/pokedex/search');

      expect(response.headers).toHaveProperty('content-security-policy');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers).not.toHaveProperty('x-powered-by');
    });

    it('libera no CORS só as origens configuradas', async () => {
      const allowed = await request(app)
        .options('/api/v1/auth/login')
        .set('Origin', 'http://localhost:3000');
      const blocked = await request(app)
        .options('/api/v1/auth/login')
        .set('Origin', 'http://malicioso.com');

      expect(allowed.headers['access-control-allow-origin']).toBe(
        'http://localhost:3000',
      );
      expect(blocked.headers).not.toHaveProperty('access-control-allow-origin');
    });

    it('bloqueia força bruta no login com 429', async () => {
      const limited = buildApp({ authRateLimitMax: 3 }).app;
      const attempt = () =>
        request(limited)
          .post('/api/v1/auth/login')
          .send({ email: 'ash@pokemon.com', password: 'errada' });

      for (let i = 0; i < 3; i++) {
        expect((await attempt()).status).toBe(401);
      }
      expect((await attempt()).status).toBe(429);
    });

    it('recusa corpo grande demais com 413', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'a'.repeat(20_000) });

      expect(response.status).toBe(413);
    });

    it('mantém o Swagger acessível', async () => {
      expect((await request(app).get('/api/docs/')).status).toBe(200);
    });
  });
});
