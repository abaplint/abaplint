import {StatementNode, StructureNode} from "../abap/nodes";

/** The structures from the root down to the direct parent of the statement, undefined if it is not in the root */
export function structurePath(root: StructureNode, statement: StatementNode): StructureNode[] | undefined {
  for (const child of root.getChildren()) {
    if (child === statement) {
      return [root];
    } else if (child instanceof StructureNode) {
      const found = structurePath(child, statement);
      if (found !== undefined) {
        return [root, ...found];
      }
    }
  }
  return undefined;
}
