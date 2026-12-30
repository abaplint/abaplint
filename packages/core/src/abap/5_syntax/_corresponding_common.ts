import {INode} from "../nodes/_inode";
import {AbstractType} from "../types/basic/_abstract_type";
import {StructureType, UnknownType, VoidType} from "../types/basic";
import {ComponentName} from "./expressions/component_name";

type RowComponent = {type: AbstractType, last: number} | "unknown" | undefined;

/** resolves a row component, trying a dashed component name before a single component name */
export function resolveRowComponent(type: AbstractType | undefined, children: readonly INode[], index: number): RowComponent {
  const dashed = ComponentName.findDashed(type, children, index);
  if (dashed !== undefined) {
    return dashed;
  } else if (isKnown(type) === false) {
    return "unknown";
  }

  const component = type instanceof StructureType ? type.getComponentByName(children[index].concatTokens()) : undefined;
  return component === undefined ? undefined : {type: component, last: index};
}

export function isTableLine(node: INode): boolean {
  return node.concatTokens().toUpperCase() === "TABLE_LINE";
}

export function isKnown(type: AbstractType | undefined): boolean {
  return type !== undefined && !(type instanceof VoidType) && !(type instanceof UnknownType);
}
