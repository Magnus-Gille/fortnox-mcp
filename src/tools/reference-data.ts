import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z, type ZodType } from 'zod';
import { defaultFortnoxOperations, type FortnoxOperations } from '../operations/index.js';
import {
  detailResponse,
  dryRunResponse,
  listResponse,
  requireConfirmation,
  textResponse,
} from '../tool-output.js';
import { referenceColumnsFor } from '../views.js';
import { REFERENCE_WRITE_DEFINITIONS, shapeWith } from '../reference-writes.js';

export { REFERENCE_WRITE_DEFINITIONS } from '../reference-writes.js';

interface ReferenceToolDefinition {
  id: string;
  swedishName: string;
  listOperation: string;
  getOperation?: string;
  getId?: string;
  identifier?: { field: string; description: string };
}

export const REFERENCE_TOOL_DEFINITIONS: readonly ReferenceToolDefinition[] = [
  {
    id: 'currencies',
    getId: 'currency',
    swedishName: 'valutor',
    listOperation: 'listCurrencies',
    getOperation: 'getCurrency',
    identifier: { field: 'code', description: 'Valutakod' },
  },
  {
    id: 'units',
    getId: 'unit',
    swedishName: 'enheter',
    listOperation: 'listUnits',
    getOperation: 'getUnit',
    identifier: { field: 'code', description: 'Enhetskod' },
  },
  {
    id: 'modes_of_payments',
    getId: 'mode_of_payment',
    swedishName: 'betalsätt',
    listOperation: 'listModesOfPayments',
    getOperation: 'getModeOfPayment',
    identifier: { field: 'code', description: 'Kod för betalsätt' },
  },
  {
    id: 'terms_of_deliveries',
    getId: 'term_of_delivery',
    swedishName: 'leveransvillkor',
    listOperation: 'listTermsOfDeliveries',
    getOperation: 'getTermOfDelivery',
    identifier: { field: 'code', description: 'Kod för leveransvillkor' },
  },
  {
    id: 'terms_of_payments',
    getId: 'term_of_payment',
    swedishName: 'betalningsvillkor',
    listOperation: 'listTermsOfPayments',
    getOperation: 'getTermOfPayment',
    identifier: { field: 'code', description: 'Kod för betalningsvillkor' },
  },
  {
    id: 'ways_of_delivery',
    getId: 'way_of_delivery',
    swedishName: 'leveranssätt',
    listOperation: 'listWaysOfDelivery',
    getOperation: 'getWayOfDelivery',
    identifier: { field: 'code', description: 'Kod för leveranssätt' },
  },
  {
    id: 'voucher_series',
    getId: 'voucher_series',
    swedishName: 'verifikationsserier',
    listOperation: 'listVoucherSeries',
    getOperation: 'getVoucherSeries',
    identifier: { field: 'code', description: 'Kod för verifikationsserie' },
  },
  {
    id: 'predefined_voucher_series',
    getId: 'predefined_voucher_series',
    swedishName: 'fördefinierade verifikationsserier',
    listOperation: 'listPredefinedVoucherSeries',
    getOperation: 'getPredefinedVoucherSeries',
    identifier: { field: 'name', description: 'Namn på fördefinierad serie' },
  },
  { id: 'account_charts', swedishName: 'kontoplanstyper', listOperation: 'listAccountCharts' },
  {
    id: 'predefined_accounts',
    getId: 'predefined_account',
    swedishName: 'fördefinierade konton',
    listOperation: 'listPredefinedAccounts',
    getOperation: 'getPredefinedAccount',
    identifier: { field: 'name', description: 'Namn på fördefinierat konto' },
  },
  {
    id: 'customer_references',
    getId: 'customer_reference',
    swedishName: 'kundreferenser',
    listOperation: 'listCustomerReferences',
    getOperation: 'getCustomerReference',
    identifier: { field: 'rowId', description: 'Kundreferensens rad-ID' },
  },
];

type DynamicOperation = (...arguments_: unknown[]) => Promise<unknown>;

const CONFIRM_NOTE = 'Kräver confirm: true; använd dryRun: true för att förhandsgranska.';

function registerReferenceWriteTools(
  server: McpServer,
  dynamicOperations: Record<string, DynamicOperation>,
): void {
  for (const definition of REFERENCE_WRITE_DEFINITIONS) {
    const scope = `company-wide setting`;
    const operation = (name: string) => {
      const fn = dynamicOperations[name];
      if (!fn) throw new Error(`Missing operation ${name}`);
      return fn;
    };
    const impact = `Ändringen gäller hela bolaget: ${definition.impact}.`;

    if (definition.create) {
      const createOperation = definition.create;
      const label = definition.createRequired?.[0];
      server.tool(
        `fortnox_create_${definition.id}`,
        `Skapa ${definition.swedishName} i Fortnox. ${impact} ${CONFIRM_NOTE}`,
        {
          ...shapeWith(definition.fields, definition.createRequired),
          confirm: z.boolean().optional().describe('Bekräfta att posten ska skapas'),
          dryRun: z.boolean().optional().describe('Visa vad som skulle skickas utan att skapa'),
          includeRaw: z.boolean().optional().describe('Inkludera rå JSON från Fortnox'),
        },
        async (arguments_) => {
          const { confirm, dryRun, includeRaw, ...fields } = arguments_ as Record<string, unknown>;
          const name =
            label && fields[label] !== undefined ? ` ${JSON.stringify(fields[label])}` : '';
          const action = `create ${definition.englishName}${name} (${scope})`;
          if (dryRun) return dryRunResponse(action, { [definition.requestKey]: fields });
          if (!confirm) requireConfirmation(action);
          const result = (await operation(createOperation)(fields)) as {
            item: Record<string, unknown>;
            raw: Record<string, unknown>;
          };
          return detailResponse(
            result.item,
            referenceColumnsFor(definition.id),
            result.raw,
            Boolean(includeRaw),
          );
        },
      );
    }

    if (definition.update) {
      const updateOperation = definition.update;
      const identifierField = definition.identifier.field;
      server.tool(
        `fortnox_update_${definition.id}`,
        `Uppdatera ${definition.swedishName} i Fortnox. ${impact} ${CONFIRM_NOTE}`,
        {
          [identifierField]: z.string().describe(definition.identifier.description),
          ...shapeWith(definition.fields, definition.updateRequired, [
            ...(definition.bodyIdentifier ? [definition.bodyIdentifier] : []),
            ...(definition.immutableOnUpdate ?? []),
          ]),
          confirm: z.boolean().optional().describe('Bekräfta att posten ska uppdateras'),
          dryRun: z.boolean().optional().describe('Visa vad som skulle skickas utan att uppdatera'),
          includeRaw: z.boolean().optional().describe('Inkludera rå JSON från Fortnox'),
        },
        async (arguments_) => {
          const {
            confirm,
            dryRun,
            includeRaw,
            [identifierField]: identifier,
            ...fields
          } = arguments_ as Record<string, unknown>;
          const action = `update ${definition.englishName} ${JSON.stringify(identifier)} (${scope})`;
          if (dryRun) return dryRunResponse(action, { [definition.requestKey]: fields });
          if (!confirm) requireConfirmation(action);
          const result = (await operation(updateOperation)(String(identifier), fields)) as {
            item: Record<string, unknown>;
            raw: Record<string, unknown>;
          };
          return detailResponse(
            result.item,
            referenceColumnsFor(definition.id),
            result.raw,
            Boolean(includeRaw),
          );
        },
      );
    }

    if (definition.delete) {
      const deleteOperation = definition.delete;
      const identifierField = definition.identifier.field;
      server.tool(
        `fortnox_delete_${definition.id}`,
        `Ta bort ${definition.swedishName} från Fortnox. ${impact} ${CONFIRM_NOTE}`,
        {
          [identifierField]: z.string().describe(definition.identifier.description),
          confirm: z.boolean().optional().describe('Bekräfta att posten ska tas bort'),
          dryRun: z.boolean().optional().describe('Visa vad som skulle göras utan att ta bort'),
        },
        async (arguments_) => {
          const {
            confirm,
            dryRun,
            [identifierField]: identifier,
          } = arguments_ as Record<string, unknown>;
          const action = `delete ${definition.englishName} ${JSON.stringify(identifier)} (${scope})`;
          if (dryRun) return dryRunResponse(action);
          if (!confirm) requireConfirmation(action);
          await operation(deleteOperation)(String(identifier));
          return textResponse(`${definition.englishName} ${JSON.stringify(identifier)} deleted.`);
        },
      );
    }
  }
}

export function registerReferenceDataTools(
  server: McpServer,
  operations: FortnoxOperations = defaultFortnoxOperations,
): void {
  const dynamicOperations = operations as unknown as Record<string, DynamicOperation>;
  for (const definition of REFERENCE_TOOL_DEFINITIONS) {
    server.tool(
      `fortnox_list_${definition.id}`,
      `Lista ${definition.swedishName} i Fortnox`,
      {
        page: z.number().int().positive().optional().describe('Sidnummer'),
        limit: z.number().int().positive().max(500).optional().describe('Antal per sida'),
        all: z.boolean().optional().describe('Hämta alla sidor'),
        includeRaw: z.boolean().optional().describe('Inkludera rå JSON från Fortnox'),
      },
      async ({ page, limit, all, includeRaw }) => {
        const result = (await dynamicOperations[definition.listOperation]?.({
          page,
          limit,
          all,
        })) as { items: Record<string, unknown>[]; raw: Record<string, unknown> };
        if (!result) throw new Error(`Missing operation ${definition.listOperation}`);
        return listResponse(
          result.items,
          referenceColumnsFor(definition.id),
          result.raw,
          result.raw.MetaInformation as Record<string, unknown> | undefined,
          includeRaw,
        );
      },
    );

    if (!definition.getOperation || !definition.identifier) continue;
    const identifierSchema: Record<string, ZodType> = {
      [definition.identifier.field]: z.string().describe(definition.identifier.description),
    };
    server.tool(
      `fortnox_get_${definition.getId}`,
      `Hämta en post ur ${definition.swedishName} i Fortnox`,
      {
        ...identifierSchema,
        includeRaw: z.boolean().optional().describe('Inkludera rå JSON från Fortnox'),
      },
      async (arguments_) => {
        const dynamicArguments = arguments_ as Record<string, unknown>;
        const identifier = String(dynamicArguments[definition.identifier!.field]);
        const result = (await dynamicOperations[definition.getOperation!]?.(identifier)) as {
          item: Record<string, unknown>;
          raw: Record<string, unknown>;
        };
        if (!result) throw new Error(`Missing operation ${definition.getOperation}`);
        return detailResponse(
          result.item,
          referenceColumnsFor(definition.id),
          result.raw,
          Boolean(dynamicArguments.includeRaw),
        );
      },
    );
  }

  registerReferenceWriteTools(server, dynamicOperations);
}
