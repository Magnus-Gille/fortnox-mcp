import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { defaultFortnoxOperations, type FortnoxOperations } from '../operations/index.js';
import {
  detailResponse,
  dryRunResponse,
  listResponse,
  requireConfirmation,
  textResponse,
} from '../tool-output.js';
import { articleFileConnectionColumns, assetFileConnectionColumns } from '../views.js';

const includeRaw = () => z.boolean().optional().describe('Inkludera rå JSON från Fortnox');
const CONFIRM_NOTE = 'Kräver confirm: true; använd dryRun: true för att förhandsgranska.';

/** Article and asset file connections (NOX-236), shaped like the voucher ones. */
export function registerFileConnectionTools(
  server: McpServer,
  operations: FortnoxOperations = defaultFortnoxOperations,
): void {
  const {
    listArticleFileConnections,
    getArticleFileConnection,
    createArticleFileConnection,
    deleteArticleFileConnection,
    listAssetFileConnections,
    createAssetFileConnection,
    deleteAssetFileConnection,
  } = operations;

  server.tool(
    'fortnox_list_article_file_connections',
    'Lista filer som är kopplade till artiklar i Fortnox. Returnerar: FileId, ArticleNumber.',
    {
      articleNumber: z.string().optional().describe('Visa bara kopplingar för denna artikel'),
      includeRaw: includeRaw(),
    },
    async ({ articleNumber, includeRaw: raw }) => {
      const result = await listArticleFileConnections({ articleNumber });
      return listResponse(result.items, articleFileConnectionColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_get_article_file_connection',
    'Hämta en filkoppling för en artikel från Fortnox.',
    { fileId: z.string().describe('Filens Id'), includeRaw: includeRaw() },
    async ({ fileId, includeRaw: raw }) => {
      const connection = await getArticleFileConnection(fileId);
      return detailResponse(connection, articleFileConnectionColumns, connection, raw);
    },
  );

  server.tool(
    'fortnox_create_article_file_connection',
    `Koppla en befintlig fil (från arkivet eller inkorgen) till en artikel i Fortnox. ${CONFIRM_NOTE}`,
    {
      articleNumber: z.string().describe('Artikelnummer'),
      fileId: z.string().describe('Filens Id i Fortnox arkiv eller inkorg'),
      confirm: z.boolean().optional().describe('Bekräfta att filen ska kopplas'),
      dryRun: z.boolean().optional().describe('Visa vad som skulle skickas utan att koppla'),
      includeRaw: includeRaw(),
    },
    async ({ articleNumber, fileId, confirm, dryRun, includeRaw: raw }) => {
      const action = `connect file ${fileId} to article ${articleNumber}`;
      if (dryRun) {
        return dryRunResponse(action, {
          ArticleFileConnection: { ArticleNumber: articleNumber, FileId: fileId },
        });
      }
      if (!confirm) requireConfirmation(action);
      const connection = await createArticleFileConnection(articleNumber, fileId);
      return detailResponse(connection, articleFileConnectionColumns, connection, raw);
    },
  );

  server.tool(
    'fortnox_delete_article_file_connection',
    `Ta bort kopplingen mellan en fil och en artikel i Fortnox. ${CONFIRM_NOTE}`,
    {
      fileId: z.string().describe('Filens Id'),
      confirm: z.boolean().optional().describe('Bekräfta att kopplingen ska tas bort'),
      dryRun: z.boolean().optional().describe('Visa vad som skulle göras utan att ta bort'),
    },
    async ({ fileId, confirm, dryRun }) => {
      const action = `delete article file connection ${fileId}`;
      if (dryRun) return dryRunResponse(action);
      if (!confirm) requireConfirmation(action);
      await deleteArticleFileConnection(fileId);
      return textResponse(`Article file connection ${fileId} deleted.`);
    },
  );

  server.tool(
    'fortnox_list_asset_file_connections',
    'Lista filer som är kopplade till anläggningstillgångar i Fortnox. Returnerar: FileId, AssetId, Name.',
    {
      assetId: z.string().optional().describe('Visa bara kopplingar för denna tillgång'),
      includeRaw: includeRaw(),
    },
    async ({ assetId, includeRaw: raw }) => {
      const result = await listAssetFileConnections({ assetId });
      return listResponse(result.items, assetFileConnectionColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_create_asset_file_connection',
    `Koppla en befintlig fil till en anläggningstillgång i Fortnox. ${CONFIRM_NOTE}`,
    {
      assetId: z.string().describe('Tillgångens Id'),
      fileId: z.string().describe('Filens Id i Fortnox arkiv eller inkorg'),
      name: z.string().optional().describe('Namn på kopplingen'),
      confirm: z.boolean().optional().describe('Bekräfta att filen ska kopplas'),
      dryRun: z.boolean().optional().describe('Visa vad som skulle skickas utan att koppla'),
      includeRaw: includeRaw(),
    },
    async ({ assetId, fileId, name, confirm, dryRun, includeRaw: raw }) => {
      const action = `connect file ${fileId} to asset ${assetId}`;
      if (dryRun) {
        return dryRunResponse(action, {
          AssetId: assetId,
          FileId: fileId,
          ...(name === undefined ? {} : { Name: name }),
        });
      }
      if (!confirm) requireConfirmation(action);
      const connection = await createAssetFileConnection(assetId, fileId, name);
      return detailResponse(connection, assetFileConnectionColumns, connection, raw);
    },
  );

  server.tool(
    'fortnox_delete_asset_file_connection',
    `Ta bort kopplingen mellan en fil och en anläggningstillgång i Fortnox. ${CONFIRM_NOTE}`,
    {
      fileId: z.string().describe('Filens Id'),
      confirm: z.boolean().optional().describe('Bekräfta att kopplingen ska tas bort'),
      dryRun: z.boolean().optional().describe('Visa vad som skulle göras utan att ta bort'),
    },
    async ({ fileId, confirm, dryRun }) => {
      const action = `delete asset file connection ${fileId}`;
      if (dryRun) return dryRunResponse(action);
      if (!confirm) requireConfirmation(action);
      await deleteAssetFileConnection(fileId);
      return textResponse(`Asset file connection ${fileId} deleted.`);
    },
  );
}
