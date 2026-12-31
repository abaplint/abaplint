import {AbstractType} from "..";
import {IRegistryLookup} from "../_iregistry";
import {IStructureComponent, StructureType, UnknownType, VoidType} from "../abap/types/basic";
import {DDIC} from "../ddic";
import {DataDefinition, ParsedDataDefinition} from "../objects";
import {resolveCDSType} from "./_cds_types";
import {parameterReference} from "./_cds_nodes";
import {findNamed} from "./_names";
import {SourceLookup} from "./_source_lookup";
import {sessionVariableType} from "./_session";

type Field = ParsedDataDefinition["fields"][number];

export class CDSDetermineTypes {

  public parseType(reg: IRegistryLookup, parsedData: ParsedDataDefinition, ddlsName: string): AbstractType {
    const ddic = new DDIC(reg);
    const sources = new SourceLookup(ddic);

    if (parsedData?.fields.length === 0) {
      return VoidType.get("DDLS:todo");
    }

    const components: IStructureComponent[] = [];
    for (const f of parsedData?.fields || []) {
      components.push({
        name: f.name,
        type: this.fieldType(ddic, sources, parsedData, f, ddlsName),
      });
    }
    return new StructureType(components, parsedData.definitionName, parsedData.definitionName, parsedData.description);
  }

  private fieldType(ddic: DDIC, sources: SourceLookup, parsedData: ParsedDataDefinition, f: Field, ddlsName: string): AbstractType {
    const parameter = f.nameInSource === undefined ? undefined : parameterReference(f.prefix, f.nameInSource.replace(/ /g, ""));
    if (parameter !== undefined) {
      return this.parameterType(ddic, parsedData, parameter, ddlsName);
    } else if (f.prefix.toUpperCase() === "$SESSION") {
      return sessionVariableType(ddic, f.nameInSource ?? f.name, ddlsName);
    } else if (f.prefix === "") {
      return this.findInSources(sources, parsedData, f.nameInSource) ?? VoidType.get("DDLS:fieldname:" + ddlsName);
    }
    return this.prefixedType(sources, parsedData, f, ddlsName);
  }

  /** "prefix.name", the prefix names a source or an association, see findNamed */
  private prefixedType(sources: SourceLookup, parsedData: ParsedDataDefinition, f: Field, ddlsName: string): AbstractType {
    const source = findNamed(parsedData.sources, f.prefix);
    if (source === undefined) {
      if (findNamed(parsedData.associations, f.prefix) !== undefined
          || f.prefix.startsWith("_")
          || this.exposedBySource(sources, parsedData, f.prefix)) {
        return VoidType.get("DDLS:association");
      }
      return new UnknownType("CDS parser error, unknown source, " + f.name + ", " + ddlsName);
    }

    const nameInSource = f.nameInSource ?? f.name;
    const lookup = sources.find(source.name);
    if (lookup.type instanceof StructureType) {
      return lookup.type.getComponentByName(nameInSource)
        ?? new UnknownType(nameInSource + " not found in " + source.name + ", CDSDetermineTypes");
    }
    // its void or unknown, also when the source is not found
    return lookup.type;
  }

  /** association exposed by one of the sources, eg. "select from ZBASE { _assoc.field }" */
  private exposedBySource(sources: SourceLookup, parsedData: ParsedDataDefinition, name: string): boolean {
    for (const source of parsedData.sources) {
      const object = sources.find(source.name).object;
      if (object?.getType() === "DDLS" && (object as DataDefinition).exposesAssociation(name)) {
        return true;
      }
    }
    return false;
  }

  /** an undeclared parameter is void, cds_check_syntax reports it */
  private parameterType(ddic: DDIC, parsedData: ParsedDataDefinition, name: string, ddlsName: string): AbstractType {
    const found = parsedData.parameters.find(p => p.name.toUpperCase() === name.toUpperCase());
    if (found === undefined) {
      return VoidType.get("DDLS:parameter:" + ddlsName);
    }
    return resolveCDSType(ddic, found.type, ddlsName).type;
  }

  /** unprefixed field, take the type from the first source containing it, void or unknown sources are skipped */
  private findInSources(sources: SourceLookup, parsedData: ParsedDataDefinition,
                        nameInSource: string | undefined): AbstractType | undefined {
    if (nameInSource === undefined) {
      return undefined;
    }
    for (const source of parsedData.sources) {
      const lookup = sources.find(source.name);
      if (lookup.type instanceof StructureType) {
        const type = lookup.type.getComponentByName(nameInSource);
        if (type) {
          return type;
        }
      }
    }
    return undefined;
  }

}
