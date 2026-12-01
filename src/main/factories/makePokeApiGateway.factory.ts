import { PokeApiAxiosGateway } from '@infrastructure/providers/poke-api-axios-gateway';
import { InMemoryPokemonGateway } from '@infrastructure/providers/in-memory-pokemon-gateway';
import { IPokeApiGateway } from '@domain/gateways/IPokeApiGateway';

export function makePokeApiGateway(useExternalApi: boolean): IPokeApiGateway {
  if (!useExternalApi) {
    return new InMemoryPokemonGateway();
  }
  return new PokeApiAxiosGateway();
}
