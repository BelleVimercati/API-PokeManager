import { Request, Response } from 'express';
import { Pokemon } from '@domain/entities/Pokemon';
import { CapturePokemonUseCase } from '@application/use-cases/Capture/CapturePokemonUseCase';
import { GetTrainerTeamUseCase } from '@application/use-cases/Capture/GetTrainerTeamUseCase';
import { ReleasePokemonUseCase } from '@application/use-cases/Capture/ReleasePokemonUseCase';
import { getAuth } from '@infrastructure/http/middlewares/authenticate';
import { CapturePokemonRequestDTO } from '@infrastructure/http/schemas/trainer-schemas';

export class CaptureController {
  constructor(
    private readonly capturePokemonUseCase: CapturePokemonUseCase,
    private readonly getTrainerTeamUseCase: GetTrainerTeamUseCase,
    private readonly releasePokemonUseCase: ReleasePokemonUseCase,
  ) {}

  async capture(req: Request, res: Response): Promise<Response> {
    // O id do treinador vem do token; o corpo só informa o nome do Pokémon
    const { name } = req.body as CapturePokemonRequestDTO;
    const pokemon = await this.capturePokemonUseCase.execute({
      trainerId: getAuth(req).id,
      pokemonName: name,
    });
    return res.status(201).json({
      message: 'Pokemon captured successfully',
      data: this.toResponse(pokemon),
    });
  }

  async getMyTeam(req: Request, res: Response): Promise<Response> {
    return this.sendTeam(getAuth(req).id, res);
  }

  async getTeam(
    req: Request<{ trainerId: string }>,
    res: Response,
  ): Promise<Response> {
    return this.sendTeam(Number(req.params.trainerId), res);
  }

  async release(
    req: Request<{ captureId: string }>,
    res: Response,
  ): Promise<Response> {
    await this.releasePokemonUseCase.execute({
      trainerId: getAuth(req).id,
      pokemonId: req.params.captureId,
    });
    return res.status(204).send();
  }

  private async sendTeam(trainerId: number, res: Response): Promise<Response> {
    const team = await this.getTrainerTeamUseCase.execute(trainerId);
    return res
      .status(200)
      .json({ data: team.map((pokemon) => this.toResponse(pokemon)) });
  }

  private toResponse(pokemon: Pokemon) {
    return {
      id: pokemon.id,
      pokedexId: pokemon.pokedexId,
      name: pokemon.name,
      types: pokemon.types,
      spriteUrl: pokemon.spriteUrl,
      level: pokemon.level,
      stats: pokemon.stats,
      trainerId: pokemon.trainerId,
      capturedAt: pokemon.capturedAt ?? null,
    };
  }
}
