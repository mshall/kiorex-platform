import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { checkKey, cleanLayout } from './dashboard-layout';
import { badRequest } from '../common/errors';

const OBJ = { schema: { type: 'object', additionalProperties: true } };
const CONSOLE = ['super_admin', 'ops_admin', 'finance', 'support', 'growth_admin'];

/** The person is always the token's subject: nobody can read or write another person's arrangement. A stale revision is answered with the current one. */
@ApiTags('internal back office')
@ApiBearerAuth()
@Controller('admin/dashboard-layouts')
export class DashboardLayoutController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles(...CONSOLE) @Get(':dashboardId') @ApiOkResponse(OBJ) @ApiOperation({ summary: "The caller's saved arrangement of one dashboard (layout null when never saved)" })
  async read(@CurrentUser() u: AuthUser, @Param('dashboardId') dashboardId: string, @Query('context') context: string) {
    const row = await this.row(u.sub, checkKey('dashboardId', dashboardId), checkKey('context', context));
    return { layout: row?.layout ?? null, revision: row ? String(row.revision) : null };
  }

  @Roles(...CONSOLE) @Put(':dashboardId') @ApiOkResponse(OBJ) @ApiOperation({ summary: "Save the caller's own arrangement; `revision` is the one that was edited (null for a first save)" })
  async save(@CurrentUser() u: AuthUser, @Param('dashboardId') dashboardId: string, @Query('context') context: string, @Body() body: Record<string, unknown>) {
    const id = checkKey('dashboardId', dashboardId);
    const ctx = checkKey('context', context);
    const layout = cleanLayout(body?.layout);
    if (layout.dashboardId !== id) throw badRequest('VALIDATION', 'layout is for another dashboard');
    const expected = body?.revision === null || body?.revision === undefined ? null : Number(body.revision);
    if (expected !== null && (!Number.isSafeInteger(expected) || expected < 1)) throw badRequest('VALIDATION', 'revision is not valid');
    const key = { sub: u.sub, dashboardId: id, context: ctx };
    const saved = expected === null
      ? (await this.prisma.dashboardLayout.createMany({ data: [{ ...key, layout }], skipDuplicates: true })).count
      : (await this.prisma.dashboardLayout.updateMany({ where: { ...key, revision: expected }, data: { layout, revision: expected + 1 } })).count;
    if (saved === 1) return { ok: true, revision: String(expected === null ? 1 : expected + 1) };
    const current = await this.row(u.sub, id, ctx);
    return { ok: false, conflict: true, layout: current?.layout ?? null, revision: current ? String(current.revision) : '' };
  }

  private row(sub: string, dashboardId: string, context: string) {
    return this.prisma.dashboardLayout.findUnique({ where: { sub_dashboardId_context: { sub, dashboardId, context } } });
  }
}
