import { Request, Response } from 'express';
import { ListTrainersUseCase } from '@application/use-cases/Trainer/ListTrainersUseCase';
import { GetTrainerByIdUseCase } from '@application/use-cases/Trainer/GetTrainerByIdUseCase';
import { UpdateTrainerUseCase } from '@application/use-cases/Trainer/UpdateTrainerUseCase';
import { ChangeTrainerRoleUseCase } from '@application/use-cases/Trainer/ChangeTrainerRoleUseCase';
import { toTrainerResponse } from '@infrastructure/http/dtos/trainer-response.dto';
import { getAuth } from '@infrastructure/http/middlewares/authenticate';
import {
  ChangeRoleRequestDTO,
  UpdateTrainerRequestDTO,
} from '@infrastructure/http/schemas/trainer-schemas';

export class TrainerController {
  constructor(
    private readonly listTrainersUseCase: ListTrainersUseCase,
    private readonly getTrainerByIdUseCase: GetTrainerByIdUseCase,
    private readonly updateTrainerUseCase: UpdateTrainerUseCase,
    private readonly changeTrainerRoleUseCase: ChangeTrainerRoleUseCase,
  ) {}

  async list(req: Request, res: Response): Promise<Response> {
    const viewer = getAuth(req);
    const trainers = await this.listTrainersUseCase.execute();
    return res.status(200).json({
      data: trainers.map((trainer) => toTrainerResponse(trainer, viewer)),
    });
  }

  async getById(
    req: Request<{ id: string }>,
    res: Response,
  ): Promise<Response> {
    // O id já foi validado e convertido pelo trainerIdParamsSchema
    const id = Number(req.params.id);
    const trainer = await this.getTrainerByIdUseCase.execute(id);
    return res.status(200).json({
      message: 'Trainer retrieved successfully',
      data: toTrainerResponse(trainer, getAuth(req)),
    });
  }

  async update(req: Request<{ id: string }>, res: Response): Promise<Response> {
    const actor = getAuth(req);
    const { name, email, specialty } = req.body as UpdateTrainerRequestDTO;
    const trainer = await this.updateTrainerUseCase.execute({
      id: Number(req.params.id),
      actor,
      name,
      email,
      specialty,
    });
    return res.status(200).json({
      message: 'Trainer updated successfully',
      data: toTrainerResponse(trainer, actor),
    });
  }

  async changeRole(
    req: Request<{ id: string }>,
    res: Response,
  ): Promise<Response> {
    const actor = getAuth(req);
    const { role } = req.body as ChangeRoleRequestDTO;
    const trainer = await this.changeTrainerRoleUseCase.execute({
      actor,
      targetId: Number(req.params.id),
      role,
    });
    return res.status(200).json({
      message: 'Trainer role updated successfully',
      data: toTrainerResponse(trainer, actor),
    });
  }
}
