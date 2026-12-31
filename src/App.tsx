import { useState } from 'react';
import { DataQualitySection } from './components/audit/index.ts';
import { EdgeStatePanel } from './components/common/index.ts';
import { FinancialsSection } from './components/financials/index.ts';
import { InputLabDrawer } from './components/input-lab/index.ts';
import { AppShell } from './components/layout/index.ts';
import { OverviewSection } from './components/overview/index.ts';
import { ProvenancePopover } from './components/provenance/index.ts';
import { RegistrySection } from './components/registry/index.ts';
import { StorySection } from './components/story/index.ts';
import { useCompanyStory } from './hooks/useCompanyStory.ts';

export function App() {
  const story = useCompanyStory();
  const [inputLabOpen, setInputLabOpen] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  return (
    <AppShell
      companyName={story.companyDisplayName}
      isBundledSample={story.isBundledSample}
      activeTab={story.activeTab}
      issueCount={story.issueCount}
      onSelectTab={story.setActiveTab}
      onOpenTestJson={() => setInputLabOpen(true)}
      onPrint={handlePrint}
    >
      {story.parseResult.status !== 'ok' || story.model === null ? (
        <EdgeStatePanel
          parseResult={
            story.parseResult.status !== 'ok'
              ? story.parseResult
              : { status: 'empty', message: 'Unable to build company story model.' }
          }
          onResetBundled={() => story.selectPreset('bundled')}
          onOpenInputLab={() => setInputLabOpen(true)}
        />
      ) : (
        <>
          {story.activeTab === 'overview' && (
            <OverviewSection
              model={story.model}
              unitMode={story.unitMode}
              onSetUnitMode={story.setUnitMode}
              onSelectTab={story.setActiveTab}
              onSelectProvenance={story.setSelectedProvenance}
            />
          )}

          {story.activeTab === 'story' && (
            <StorySection
              model={story.model}
              sortOrder={story.sortOrder}
              onSetSortOrder={story.setSortOrder}
              onSelectProvenance={story.setSelectedProvenance}
            />
          )}

          {story.activeTab === 'financials' && (
            <FinancialsSection
              model={story.model}
              unitMode={story.unitMode}
              onSetUnitMode={story.setUnitMode}
              onSelectProvenance={story.setSelectedProvenance}
            />
          )}

          {story.activeTab === 'registry' && (
            <RegistrySection
              model={story.model}
              onSelectProvenance={story.setSelectedProvenance}
            />
          )}

          {story.activeTab === 'audit' && (
            <DataQualitySection
              model={story.model}
              unitMode={story.unitMode}
              onSetUnitMode={story.setUnitMode}
              onSelectProvenance={story.setSelectedProvenance}
            />
          )}
        </>
      )}

      <InputLabDrawer
        isOpen={inputLabOpen}
        activePresetId={story.presetId}
        currentRawInput={story.rawInput}
        onClose={() => setInputLabOpen(false)}
        onSelectPreset={story.selectPreset}
        onApplyCustomJson={story.loadCustomJson}
      />

      <ProvenancePopover
        selected={story.selectedProvenance}
        model={story.model}
        onClose={() => story.setSelectedProvenance(null)}
      />
    </AppShell>
  );
}
