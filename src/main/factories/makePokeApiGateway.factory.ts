import { PokeApiAxiosGateway } from '@infrastructure/providers/poke-api-axios-gateway';
import { InMemoryPokemonGateway } from '@infrastructure/providers/in-memory-pokemon-gateway';
import { IPokeApiGateway } from '@domain/gateways/IPokeApiGateway';
import { env } from '@main/config/env';

export function makePokeApiGateway(): IPokeApiGateway {
  if (!env.USE_EXTERNAL_API) {
    return new InMemoryPokemonGateway();
  }
  return new PokeApiAxiosGateway();
}
