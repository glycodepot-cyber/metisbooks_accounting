import React from "react";
// @ts-ignore
import LyntellAiStudioWorkspaceV1 from "./LyntellAIStudioWorkspaceV1";

export interface LyntellAiStudioWorkspaceProps {
  [key: string]: unknown;
}

export const LyntellAiStudioWorkspace: React.FC<LyntellAiStudioWorkspaceProps> = (props) => {
  return <LyntellAiStudioWorkspaceV1 {...props} />;
};

export default LyntellAiStudioWorkspace;
