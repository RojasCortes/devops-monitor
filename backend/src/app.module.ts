import { Module, type DynamicModule } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { AlertsController } from './alerts/alerts.controller.js'
import { AlertsService } from './alerts/alerts.service.js'
import { Attempts } from './auth/attempts.js'
import { AuthController } from './auth/auth.controller.js'
import { AuthGuard } from './auth/auth.guard.js'
import { AuthService } from './auth/auth.service.js'
import { ChecksService } from './checks/checks.service.js'
import { Worker } from './checks/worker.js'
import { DashboardController } from './dashboard/dashboard.controller.js'
import { DemoData } from './demo/demo-data.js'
import { DemoTargetController } from './demo/demo-target.controller.js'
import { DeploymentsController } from './deployments/deployments.controller.js'
import { HealthController } from './health/health.controller.js'
import { IncidentsController } from './incidents/incidents.controller.js'
import { ChecksMetrics } from './metrics/metrics.js'
import { GitHubController } from './pipelines/github.controller.js'
import { PipelinesController } from './pipelines/pipelines.controller.js'
import { ServicesController } from './services/services.controller.js'
import { ServicesService } from './services/services.service.js'
import { Settings } from './settings.js'
import { Outbound } from './shared/outbound.js'
import { PrismaService } from './shared/prisma.service.js'
import { FirstAdmin } from './users/first-admin.js'
import { UsersController } from './users/users.controller.js'

@Module({})
export class AppModule {
  static with(settings: Settings): DynamicModule {
    const issuer = 'devops-monitor'
    return {
      module: AppModule,
      imports: [
        JwtModule.register({
          secret: settings.jwtSecret,
          signOptions: { algorithm: 'HS256', issuer, expiresIn: '8h' },
          verifyOptions: { algorithms: ['HS256'], issuer },
        }),
      ],
      controllers: [
        AuthController,
        DashboardController,
        ServicesController,
        IncidentsController,
        DeploymentsController,
        PipelinesController,
        AlertsController,
        UsersController,
        GitHubController,
        HealthController,
        DemoTargetController,
      ],
      providers: [
        { provide: Settings, useValue: settings },
        { provide: APP_GUARD, useClass: AuthGuard },
        PrismaService,
        AuthService,
        Attempts,
        Outbound,
        ChecksMetrics,
        ChecksService,
        AlertsService,
        Worker,
        ServicesService,
        FirstAdmin,
        DemoData,
      ],
    }
  }
}
