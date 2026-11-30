import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {DataDefinition, ParsedDataDefinition} from "../objects/data_definition";
import {Table} from "../objects/table";
import {View} from "../objects/view";
import {CDSExtendView} from "./expressions";
import {isSystemField} from "./_session";

/** value of the annotation @Environment.systemField, eg. "#CLIENT", undefined if not annotated with a known value.
 * In ABAP SQL such a parameter is passed the system field implicitly, #CLIENT cannot be passed explicitly.
 * In CDS the annotation has no effect, each parameter needs an actual parameter */
export function findSystemField(parameter: {annotations: string[]}): string | undefined {
  for (const a of parameter.annotations) {
    const value = a.replace(/\s/g, "").toUpperCase().match(/^@<?ENVIRONMENT[.:].*SYSTEMFIELD:(#\w+)/)?.[1];
    if (value !== undefined && isSystemField(value)) {
      return value;
    }
  }
  return undefined;
}

export type CDSParameter = ParsedDataDefinition["parameters"][number];

/** a problem found in CDS or in ABAP SQL, at the token */
export type CDSParameterFinding = {token: AbstractToken, message: string};

/** parameters of the entity found for the name, none for a table or DDIC view, undefined if they are not known: found
 * via the SQL view name, also when the definition cannot be parsed, or found an extension, named like the extended entity */
export function findEntityParameters(found: Table | DataDefinition | View | undefined, name: string): CDSParameter[] | undefined {
  if (found instanceof Table || found instanceof View) {
    return [];
  } else if (!(found instanceof DataDefinition)
      || found.getDefinitionName()?.toUpperCase() !== name.toUpperCase()
      || found.getTree()?.get() instanceof CDSExtendView) {
    return undefined;
  }
  return found.getParsedData()?.parameters;
}

export type SuppliedParameter<T> = {node: T, name: string, declaration: CDSParameter | undefined};

/** each supplied parameter with its declaration, in the order supplied, and the declared parameters not supplied,
 * names are not case sensitive */
export function matchParameters<T>(declared: readonly CDSParameter[], supplied: readonly {node: T, name: string}[]):
{supplied: SuppliedParameter<T>[], missing: CDSParameter[]} {
  const byName = new Map(declared.map(d => [d.name.toUpperCase(), d]));
  const suppliedNames = new Set(supplied.map(s => s.name.toUpperCase()));
  return {
    supplied: supplied.map(s => ({...s, declaration: byName.get(s.name.toUpperCase())})),
    missing: declared.filter(d => suppliedNames.has(d.name.toUpperCase()) === false),
  };
}

/** a supplied parameter without declaration, an entity without parameters is reported as such */
export function unknownParameterMessage(parameter: string, entity: string, declared: readonly CDSParameter[]): string {
  return declared.length === 0
    ? `"${entity}" has no parameters`
    : `CDS parameter "${parameter}" not found in "${entity}"`;
}

export function missingParameterMessage(parameter: CDSParameter, entity: string): string {
  return `CDS parameter "${parameter.name}" of "${entity}" must be supplied`;
}
