import type { MigrationRuntimeConfig } from "./migrationTypes";
import { RecentThreadsSection } from "./migrationUiComponents";
import { RecentHomeControls } from "./recentPreview/RecentHomeControls";
import { useRecentHomeActions } from "./recentPreview/useRecentHomeActions";
import { useRecentThreads } from "./recentPreview/useRecentThreads";

export function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
  const { errorMessage, isLoading, threads } = useRecentThreads(config.recentThreadsApiUrl, config.pollIntervalMs);
  const homeActions = useRecentHomeActions(config);

  return (
    <>
      <RecentHomeControls
        addGroupMember={homeActions.addGroupMember}
        config={config}
        groupError={homeActions.groupError}
        groupMemberInput={homeActions.groupMemberInput}
        groupMembers={homeActions.groupMembers}
        groupName={homeActions.groupName}
        isCreatingGroup={homeActions.isCreatingGroup}
        isLoggingOut={homeActions.isLoggingOut}
        isSearching={homeActions.isSearching}
        logoutError={homeActions.logoutError}
        onCreateGroupSubmit={homeActions.handleCreateGroupSubmit}
        onGroupMemberInputChange={homeActions.setGroupMemberInput}
        onGroupNameChange={homeActions.setGroupName}
        onLogout={() => {
          void homeActions.handleLogout();
        }}
        onRemoveGroupMember={homeActions.removeGroupMember}
        onSearchSubmit={homeActions.handleSearchSubmit}
        onSearchValueChange={homeActions.setSearchValue}
        searchError={homeActions.searchError}
        searchValue={homeActions.searchValue}
      />

      <RecentThreadsSection config={config} threads={threads} isLoading={isLoading} errorMessage={errorMessage} />
    </>
  );
}
