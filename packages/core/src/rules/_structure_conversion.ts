import {ExpressionNode} from "../abap/nodes";
import {MappingLevel} from "../abap/5_syntax/_corresponding_mapping";
import {columns} from "../abap/5_syntax/_character_start";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DataReference, ObjectReferenceType, StructureType, TableType} from "../abap/types/basic";
import {elementaryType} from "./_conversion";
import {identicalTypes} from "./_procedure_analysis";

/** The same component names and types in the same order, undefined if it is not known, e.g. for generic, void and unknown
 * types. Tables are the same if their rows are */
export function sameShape(first: AbstractType, second: AbstractType): boolean | undefined {
  if (first === second) {
    return true;
  } else if (first instanceof StructureType && second instanceof StructureType) {
    const [left, right] = [columns(first), columns(second)];
    if (left.length !== right.length || left.some((c, i) => c.name.toUpperCase() !== right[i].name.toUpperCase())) {
      return false;
    }
    const found = left.map((c, i) => sameShape(c.type, right[i].type));
    return found.includes(false) ? false : found.includes(undefined) ? undefined : true;
  } else if (first instanceof TableType && second instanceof TableType) {
    return sameShape(first.getRowType(), second.getRowType());
  } else if (first instanceof DataReference && second instanceof DataReference) {
    return sameShape(first.getType(), second.getType());
  } else if (first instanceof ObjectReferenceType && second instanceof ObjectReferenceType) {
    return identicalTypes(first, second);
  }

  const [left, right] = [elementaryType(first), elementaryType(second)];
  if (left !== undefined && right !== undefined) {
    return identicalTypes(left, right);
  }
  return kindOf(first) === undefined || kindOf(second) === undefined ? undefined : false;
}

function kindOf(type: AbstractType): string | undefined {
  if (type instanceof StructureType || type instanceof TableType
      || type instanceof DataReference || type instanceof ObjectReferenceType) {
    return type.constructor.name;
  }
  return elementaryType(type) ? "elementary" : undefined;
}

/** The structures, or the rows of two tables. Undefined if none of the two is a structure, or if one is not known */
export function convertedStructures(first: AbstractType | undefined, second: AbstractType | undefined):
{first: AbstractType, second: AbstractType} | undefined {
  while (first instanceof TableType && second instanceof TableType) {
    if (first.isWithHeader() || second.isWithHeader()) {
      return undefined;
    }
    [first, second] = [first.getRowType(), second.getRowType()];
  }
  if (first === undefined || second === undefined
      || !(first instanceof StructureType || second instanceof StructureType)
      || [first, second].some(t => !(t instanceof StructureType) && elementaryType(t) === undefined)) {
    return undefined;
  }
  return {first, second};
}

/** The paths of all components in upper case, "SUB-A" for the ones in substructures */
export function componentPaths(structure: StructureType, prefix = ""): string[] {
  return columns(structure).filter(c => c.name !== "").flatMap(c => {
    const path = prefix + c.name.toUpperCase();
    return c.type instanceof StructureType ? componentPaths(c.type, path + "-") : [path];
  });
}

/** The paths without the ones that belong to one of the names, "SUB" stands for all components of it */
export function withoutNames(paths: readonly string[], names: readonly string[]): string[] {
  const upper = names.map(n => n.toUpperCase());
  return paths.filter(p => !upper.some(n => p === n || p.startsWith(n + "-")));
}

/** The components of the target that get no value of their own type by their name. Substructures are assigned by name too, and
 * so are the rows of tables in the components with "deep", or with MAPPING and EXCEPT, which imply it */
export function notFilled(target: StructureType, source: StructureType, deep: boolean, level?: MappingLevel): string[] {
  const ret: string[] = [];
  const isDeep = deep || (level !== undefined && (level.rules.length > 0 || level.except.length > 0 || level.all !== undefined));
  for (const component of columns(target)) {
    const name = component.name.toUpperCase();
    if (name === "") {
      continue;
    }
    const type = component.type;
    const paths = type instanceof StructureType ? componentPaths(type, name + "-") : [name];
    const rule = level?.rules.find(r => r.target.concatTokens().toUpperCase() === name);
    let from: AbstractType | undefined;
    if (rule !== undefined) {
      from = rule.source ? mappedType(rule.source, source) : undefined;
      if (!(from instanceof StructureType) && !(from instanceof TableType)) {
        continue; // a DEFAULT, or a component that is named in the source
      }
    } else if (level?.all !== undefined || level?.except.some(e => e.concatTokens().toUpperCase() === name)) {
      ret.push(...paths);
      continue;
    } else {
      from = source.getComponentByName(name);
      if (from === undefined) {
        ret.push(...paths);
        continue;
      }
    }

    if (type instanceof StructureType && from instanceof StructureType) {
      ret.push(...notFilled(type, from, isDeep, rule?.nested).map(n => name + "-" + n));
      continue;
    }
    const row = type instanceof TableType ? type.getRowType() : undefined;
    const fromRow = from instanceof TableType ? from.getRowType() : undefined;
    if (isDeep && row instanceof StructureType && fromRow instanceof StructureType) {
      if (notFilled(row, fromRow, isDeep, rule?.nested).length > 0) {
        ret.push(name);
      }
    } else if (rule?.nested === undefined && sameShape(from, type) === false) {
      ret.push(...paths);
    }
  }
  return ret;
}

/** the type of "s1" or "s-a" on the right side of a mapping rule, undefined for anything else */
function mappedType(chain: ExpressionNode, source: StructureType): AbstractType | undefined {
  let type: AbstractType | undefined = source;
  for (const name of chain.concatTokens().split("-")) {
    type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
  }
  return type;
}
