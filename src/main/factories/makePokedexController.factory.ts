import { SearchPokedexUseCase } from '@application/use-cases/Pokedex/SearchPokedexUseCase';
import { PokedexController } from '@infrastructure/http/controllers/PokedexController';
import { Dependencies } from '@main/dependencies';

export function makePokedexController({
  pokeApiGateway,
}: Dependencies): PokedexController {
  return new PokedexController(new SearchPokedexUseCase(pokeApiGateway));
}
