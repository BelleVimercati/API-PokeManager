import { ListTrainersUseCase } from '@application/use-cases/Trainer/ListTrainersUseCase';
import { GetTrainerByIdUseCase } from '@application/use-cases/Trainer/GetTrainerByIdUseCase';
import { UpdateTrainerUseCase } from '@application/use-cases/Trainer/UpdateTrainerUseCase';
import { ChangeTrainerRoleUseCase } from '@application/use-cases/Trainer/ChangeTrainerRoleUseCase';
import { TrainerController } from '@infrastructure/http/controllers/TrainerController';
import { Dependencies } from '@main/dependencies';

export function makeTrainerController({
  trainerRepository,
  refreshTokenRepository,
}: Dependencies): TrainerController {
  return new TrainerController(
    new ListTrainersUseCase(trainerRepository),
    new GetTrainerByIdUseCase(trainerRepository),
    new UpdateTrainerUseCase(trainerRepository),
    new ChangeTrainerRoleUseCase(trainerRepository, refreshTokenRepository),
  );
}
