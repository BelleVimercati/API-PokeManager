import { CapturePokemonUseCase } from '@application/use-cases/Capture/CapturePokemonUseCase';
import { GetTrainerTeamUseCase } from '@application/use-cases/Capture/GetTrainerTeamUseCase';
import { ReleasePokemonUseCase } from '@application/use-cases/Capture/ReleasePokemonUseCase';
import { CaptureController } from '@infrastructure/http/controllers/CaptureController';
import { Dependencies } from '@main/dependencies';

export function makeCaptureController({
  pokemonRepository,
  trainerRepository,
  pokeApiGateway,
}: Dependencies): CaptureController {
  return new CaptureController(
    new CapturePokemonUseCase(
      pokemonRepository,
      trainerRepository,
      pokeApiGateway,
    ),
    new GetTrainerTeamUseCase(pokemonRepository, trainerRepository),
    new ReleasePokemonUseCase(pokemonRepository, trainerRepository),
  );
}
