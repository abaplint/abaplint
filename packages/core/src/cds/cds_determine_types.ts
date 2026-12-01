import {AbstractType, IRegistry} from "..";
import {IStructureComponent, StructureType, UnknownType, VoidType} from "../abap/types/basic";
import {DDIC} from "../ddic";
import {DataDefinition, ParsedDataDefinition} from "../objects";
import {IObject} from "../objects/_iobject";
import {resolveCDSType} from "./_cds_types";
import {parameterReference} from "./_cds_nodes";
import {findNamed} from "./_names";
import {sessionVariableType} from "./_session";

type Field = ParsedDataDefinition["fields"][number];

export class CDSDetermineTypes {

  /** owner: the CDS view, its lookups are recorded, see IDDICTypeContext */
  public parseType(reg: IRegistry, parsedData: ParsedDataDefinition, ddlsName: string, owner?: IObject): AbstractType {
    const ddic = new DDIC(reg, owner);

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

  /** "prefix.name", the prefix names a source or an association, see findNamed */
  private prefixedType(ddic: DDIC, parsedData: ParsedDataDefinition, f: Field, ddlsName: string): AbstractType {
    const source = findNamed(parsedData.sources, f.prefix);
    if (source === undefined) {
      if (findNamed(parsedData.associations, f.prefix) !== undefined
          || f.prefix.startsWith("_")
          || this.exposedBySource(ddic, parsedData, f.prefix)) {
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

  /** association exposed by one of the sources, eg. "select from ZBASE { _assoc.field }" */
  private exposedBySource(ddic: DDIC, parsedData: ParsedDataDefinition, name: string): boolean {
    for (const source of parsedData.sources) {
      const object = ddic.lookupTableOrView(source.name).object;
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
