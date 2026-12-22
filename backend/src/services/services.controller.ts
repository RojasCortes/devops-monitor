import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { AdminOnly } from '../auth/auth.guard.js'
import { CheckError } from '../generated/prisma/enums.js'
import { Id } from '../shared/validation.js'
import {
  CreateServiceRequest,
  ResponseTimePoint,
  ServiceDetailResponse,
  ServiceResponse,
  ServiceSummaryResponse,
  UpdateServiceRequest,
} from './services.dto.js'
import { ServicesService } from './services.service.js'

export class CheckResponse {
  at: Date
  ok: boolean
  responseMs: number
  statusCode: number | null
  error: CheckError | null
}

@ApiTags('Services')
@ApiBearerAuth()
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  /** Every service with its state and the last 30 days. */
  @Get()
  list(): Promise<ServiceSummaryResponse[]> {
    return this.services.list()
  }

  /** Register a service. Its first check runs within a second. Administrators only. */
  @AdminOnly()
  @Post()
  create(@Body() request: CreateServiceRequest): Promise<ServiceResponse> {
    return this.services.create(request)
  }

  /** Service with its uptime over several periods. */
  @Get(':id')
  get(@Param('id', Id) id: number): Promise<ServiceDetailResponse> {
    return this.services.get(id)
  }

  /** Response times of the last 24 hours, in steps of 15 minutes. */
  @Get(':id/response-times')
  responseTimes(@Param('id', Id) id: number): Promise<ResponseTimePoint[]> {
    return this.services.responseTimes(id)
  }

  /** Change, pause or resume a service. A new address or a pause closes its open incident. Administrators only. */
  @AdminOnly()
  @Patch(':id')
  update(@Param('id', Id) id: number, @Body() request: UpdateServiceRequest): Promise<ServiceResponse> {
    return this.services.update(id, request)
  }

  /** Delete a service with its history. Administrators only. */
  @AdminOnly()
  @HttpCode(204)
  @Delete(':id')
  async delete(@Param('id', Id) id: number) {
    await this.services.delete(id)
  }

  /** Check a service now, and count the result like any other. Administrators only. */
  @AdminOnly()
  @HttpCode(200)
  @Post(':id/check')
  check(@Param('id', Id) id: number): Promise<CheckResponse> {
    return this.services.checkNow(id)
  }
}
