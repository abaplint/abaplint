import {AbstractType, IRegistry} from "..";
import {IStructureComponent, StructureType, UnknownType, VoidType} from "../abap/types/basic";
import {DDIC} from "../ddic";
import {ParsedDataDefinition} from "../objects";
import {resolveCDSType} from "./_cds_types";
import {parameterReference} from "./_cds_nodes";
import {sessionVariableType} from "./_session";

type Field = ParsedDataDefinition["fields"][number];

export class CDSDetermineTypes {

  public parseType(reg: IRegistry, parsedData: ParsedDataDefinition, ddlsName: string): AbstractType {
    const ddic = new DDIC(reg);

    if (parsedData?.fields.length === 0) {
      return VoidType.get("DDLS:todo");
    }

    const components: IStructureComponent[] = [];
    for (const f of parsedData?.fields || []) {
      components.push({
        name: f.name,
        type: this.fieldType(ddic, parsedData, f, ddlsName),
      });
    }
    return new StructureType(components, parsedData.definitionName, parsedData.definitionName, parsedData.description);
  }

  private fieldType(ddic: DDIC, parsedData: ParsedDataDefinition, f: Field, ddlsName: string): AbstractType {
    const parameter = f.nameInSource === undefined ? undefined : parameterReference(f.prefix, f.nameInSource.replace(/ /g, ""));
    if (parameter !== undefined) {
      return this.parameterType(ddic, parsedData, parameter, ddlsName);
    } else if (f.prefix.toUpperCase() === "$SESSION") {
      return sessionVariableType(ddic, f.nameInSource ?? f.name, ddlsName);
    } else if (f.prefix === "") {
      return this.findInSources(ddic, parsedData, f.nameInSource) ?? VoidType.get("DDLS:fieldname:" + ddlsName);
    }
    return this.prefixedType(ddic, parsedData, f, ddlsName);
  }

  /** "prefix.name", the prefix is a source, its alias or an association */
  private prefixedType(ddic: DDIC, parsedData: ParsedDataDefinition, f: Field, ddlsName: string): AbstractType {
    const prefixUpper = f.prefix.toUpperCase();
    const source = parsedData.sources.find((s) => s.as?.toUpperCase() === prefixUpper)
      ?? parsedData.sources.find((s) => s.name.toUpperCase() === prefixUpper);
    if (source === undefined) {
      const association = parsedData.associations.some((a) =>
        a.name.toUpperCase() === prefixUpper || a.as?.toUpperCase() === prefixUpper);
      if (association || prefixUpper.startsWith("_")) {
        return VoidType.get("DDLS:association");
      }
      return new UnknownType("CDS parser error, unknown source, " + f.name + ", " + ddlsName);
    }

    const nameInSource = f.nameInSource ?? f.name;
    const lookup = ddic.lookupTableOrView(source.name);
    if (lookup.type instanceof StructureType) {
      return lookup.type.getComponentByName(nameInSource)
        ?? new UnknownType(nameInSource + " not found in " + source.name + ", CDSDetermineTypes");
    }
    // its void or unknown, also when the source is not found
    return lookup.type;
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
  private findInSources(ddic: DDIC, parsedData: ParsedDataDefinition, nameInSource: string | undefined): AbstractType | undefined {
    if (nameInSource === undefined) {
      return undefined;
    }
    for (const source of parsedData.sources) {
      const lookup = ddic.lookupTableOrView(source.name);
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
