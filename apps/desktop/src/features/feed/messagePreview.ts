import { createContext, useContext } from "react";

/**
 * True inside the copy of a held message (MessageMenu): the same components draw it, leaving out
 * what must exist only once, which is the ids, the dialogs and the edit box.
 */
export const PreviewContext = createContext(false);

export const useIsPreview = () => useContext(PreviewContext);
