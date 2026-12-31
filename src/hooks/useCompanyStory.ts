/**
 * Thin React state hook connecting src/core/ pipelines to UI views.
 * Never throws when switching between presets or loading custom JSON.
 */

import { useCallback, useMemo, useState } from 'react';
import bundledFilings from '../data/filings.json';
import {
  FIXTURE_PRESETS,
  type FixturePreset,
} from '../data/fixtures.ts';
import {
  buildCompanyStory,
  type CompanyStoryModel,
  type FinancialMode,
  type ProvenanceMeta,
} from '../core/domain/index.ts';
import { parseFilingsInput, type ParseResult } from '../core/schema/index.ts';

export type AppTab = 'overview' | 'story' | 'financials' | 'registry' | 'audit';
export type SortOrder = 'newest' | 'oldest';
export type DatasetPresetId = 'bundled' | 'empty' | 'malformed' | 'wrongSchema' | 'veryLong' | 'custom';

export interface SelectedProvenance {
  readonly label: string;
  readonly valueDisplay: string;
  readonly provenance: ProvenanceMeta;
}

export interface CompanyStoryState {
  readonly presetId: DatasetPresetId;
  readonly rawInput: string;
  readonly parseResult: ParseResult;
  readonly model: CompanyStoryModel | null;
  readonly companyDisplayName: string;
  readonly isBundledSample: boolean;
  readonly issueCount: number;
  readonly activeTab: AppTab;
  readonly unitMode: FinancialMode;
  readonly sortOrder: SortOrder;
  readonly selectedProvenance: SelectedProvenance | null;
  readonly setActiveTab: (tab: AppTab) => void;
  readonly setUnitMode: (mode: FinancialMode) => void;
  readonly setSortOrder: (order: SortOrder) => void;
  readonly setSelectedProvenance: (item: SelectedProvenance | null) => void;
  readonly selectPreset: (id: Exclude<DatasetPresetId, 'custom'>) => void;
  readonly loadCustomJson: (jsonText: string) => void;
}

const BUNDLED_JSON_STRING = JSON.stringify(bundledFilings, null, 2);

function getPresetPayload(id: Exclude<DatasetPresetId, 'custom'>): string {
  if (id === 'bundled') {
    return BUNDLED_JSON_STRING;
  }
  const preset: FixturePreset | undefined = FIXTURE_PRESETS.find((p) => p.id === id);
  return preset?.payload ?? '';
}

export function useCompanyStory(): CompanyStoryState {
  const [presetId, setPresetId] = useState<DatasetPresetId>('bundled');
  const [rawInput, setRawInput] = useState<string>(BUNDLED_JSON_STRING);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [unitMode, setUnitMode] = useState<FinancialMode>('asFiled');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [selectedProvenance, setSelectedProvenance] = useState<SelectedProvenance | null>(null);

  const parseResult = useMemo<ParseResult>(() => {
    if (presetId === 'bundled') {
      return parseFilingsInput(bundledFilings);
    }
    return parseFilingsInput(rawInput);
  }, [presetId, rawInput]);

  const model = useMemo<CompanyStoryModel | null>(() => {
    if (parseResult.status !== 'ok') {
      return null;
    }
    return buildCompanyStory(parseResult.data);
  }, [parseResult]);

  const companyDisplayName = useMemo(() => {
    if (model !== null) {
      return model.snapshot.company;
    }
    if (parseResult.status === 'empty') {
      return 'No company loaded';
    }
    return 'Invalid filings dataset';
  }, [model, parseResult.status]);

  const issueCount = model?.audit.issues.length ?? 0;

  const selectPreset = useCallback((id: Exclude<DatasetPresetId, 'custom'>) => {
    setPresetId(id);
    setRawInput(getPresetPayload(id));
    setSelectedProvenance(null);
  }, []);

  const loadCustomJson = useCallback((jsonText: string) => {
    setPresetId('custom');
    setRawInput(jsonText);
    setSelectedProvenance(null);
  }, []);

  return {
    presetId,
    rawInput,
    parseResult,
    model,
    companyDisplayName,
    isBundledSample: presetId === 'bundled',
    issueCount,
    activeTab,
    unitMode,
    sortOrder,
    selectedProvenance,
    setActiveTab,
    setUnitMode,
    setSortOrder,
    setSelectedProvenance,
    selectPreset,
    loadCustomJson,
  };
}
