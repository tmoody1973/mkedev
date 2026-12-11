/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agents_contextCache from "../agents/contextCache.js";
import type * as agents_status from "../agents/status.js";
import type * as agents_tools from "../agents/tools.js";
import type * as agents_zoning from "../agents/zoning.js";
import type * as cache from "../cache.js";
import type * as commercialProperties from "../commercialProperties.js";
import type * as conversations from "../conversations.js";
import type * as crons from "../crons.js";
import type * as developmentSites from "../developmentSites.js";
import type * as documents_analyze from "../documents/analyze.js";
import type * as documents_analyzeHelpers from "../documents/analyzeHelpers.js";
import type * as documents_classify from "../documents/classify.js";
import type * as documents_classifyFields from "../documents/classifyFields.js";
import type * as documents_enrich from "../documents/enrich.js";
import type * as documents_upload from "../documents/upload.js";
import type * as gemini from "../gemini.js";
import type * as homes from "../homes.js";
import type * as http from "../http.js";
import type * as http_planningIngestion from "../http/planningIngestion.js";
import type * as ingestion_commercialSync from "../ingestion/commercialSync.js";
import type * as ingestion_commercialSyncMutations from "../ingestion/commercialSyncMutations.js";
import type * as ingestion_corpusConfig from "../ingestion/corpusConfig.js";
import type * as ingestion_documents from "../ingestion/documents.js";
import type * as ingestion_fileSearchStores from "../ingestion/fileSearchStores.js";
import type * as ingestion_firecrawl from "../ingestion/firecrawl.js";
import type * as ingestion_gemini from "../ingestion/gemini.js";
import type * as ingestion_homesSync from "../ingestion/homesSync.js";
import type * as ingestion_homesSyncMutations from "../ingestion/homesSyncMutations.js";
import type * as ingestion_index from "../ingestion/index.js";
import type * as ingestion_planningDocuments from "../ingestion/planningDocuments.js";
import type * as ingestion_rag from "../ingestion/rag.js";
import type * as ingestion_ragV2 from "../ingestion/ragV2.js";
import type * as ingestion_trigger from "../ingestion/trigger.js";
import type * as ingestion_types from "../ingestion/types.js";
import type * as ingestion_vacantLotsSync from "../ingestion/vacantLotsSync.js";
import type * as ingestion_vacantLotsSyncMutations from "../ingestion/vacantLotsSyncMutations.js";
import type * as lib_geminiClient from "../lib/geminiClient.js";
import type * as lib_geminiErrors from "../lib/geminiErrors.js";
import type * as lib_imageCap from "../lib/imageCap.js";
import type * as lib_models from "../lib/models.js";
import type * as lib_opik from "../lib/opik.js";
import type * as mapbox from "../mapbox.js";
import type * as reports from "../reports.js";
import type * as users from "../users.js";
import type * as vacantLots from "../vacantLots.js";
import type * as visualization_analyze from "../visualization/analyze.js";
import type * as visualization_districtStandards from "../visualization/districtStandards.js";
import type * as visualization_gallery from "../visualization/gallery.js";
import type * as visualization_generate from "../visualization/generate.js";
import type * as visualization_prompts from "../visualization/prompts.js";
import type * as visualization_usage from "../visualization/usage.js";
import type * as visualization_zoningCheck from "../visualization/zoningCheck.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "agents/contextCache": typeof agents_contextCache;
  "agents/status": typeof agents_status;
  "agents/tools": typeof agents_tools;
  "agents/zoning": typeof agents_zoning;
  cache: typeof cache;
  commercialProperties: typeof commercialProperties;
  conversations: typeof conversations;
  crons: typeof crons;
  developmentSites: typeof developmentSites;
  "documents/analyze": typeof documents_analyze;
  "documents/analyzeHelpers": typeof documents_analyzeHelpers;
  "documents/classify": typeof documents_classify;
  "documents/classifyFields": typeof documents_classifyFields;
  "documents/enrich": typeof documents_enrich;
  "documents/upload": typeof documents_upload;
  gemini: typeof gemini;
  homes: typeof homes;
  http: typeof http;
  "http/planningIngestion": typeof http_planningIngestion;
  "ingestion/commercialSync": typeof ingestion_commercialSync;
  "ingestion/commercialSyncMutations": typeof ingestion_commercialSyncMutations;
  "ingestion/corpusConfig": typeof ingestion_corpusConfig;
  "ingestion/documents": typeof ingestion_documents;
  "ingestion/fileSearchStores": typeof ingestion_fileSearchStores;
  "ingestion/firecrawl": typeof ingestion_firecrawl;
  "ingestion/gemini": typeof ingestion_gemini;
  "ingestion/homesSync": typeof ingestion_homesSync;
  "ingestion/homesSyncMutations": typeof ingestion_homesSyncMutations;
  "ingestion/index": typeof ingestion_index;
  "ingestion/planningDocuments": typeof ingestion_planningDocuments;
  "ingestion/rag": typeof ingestion_rag;
  "ingestion/ragV2": typeof ingestion_ragV2;
  "ingestion/trigger": typeof ingestion_trigger;
  "ingestion/types": typeof ingestion_types;
  "ingestion/vacantLotsSync": typeof ingestion_vacantLotsSync;
  "ingestion/vacantLotsSyncMutations": typeof ingestion_vacantLotsSyncMutations;
  "lib/geminiClient": typeof lib_geminiClient;
  "lib/geminiErrors": typeof lib_geminiErrors;
  "lib/imageCap": typeof lib_imageCap;
  "lib/models": typeof lib_models;
  "lib/opik": typeof lib_opik;
  mapbox: typeof mapbox;
  reports: typeof reports;
  users: typeof users;
  vacantLots: typeof vacantLots;
  "visualization/analyze": typeof visualization_analyze;
  "visualization/districtStandards": typeof visualization_districtStandards;
  "visualization/gallery": typeof visualization_gallery;
  "visualization/generate": typeof visualization_generate;
  "visualization/prompts": typeof visualization_prompts;
  "visualization/usage": typeof visualization_usage;
  "visualization/zoningCheck": typeof visualization_zoningCheck;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
