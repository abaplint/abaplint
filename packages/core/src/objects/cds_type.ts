import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {UnknownType, VoidType} from "../abap/types/basic";
import {cloneType} from "../abap/types/basic/_clone_type";
import {CDSParser} from "../cds/cds_parser";
import {resolveCDSType} from "../cds/_cds_types";
import {CDSEnumeration, CDSType as CDSTypeExpression} from "../cds/expressions";
import {DDIC} from "../ddic";
import {DDICTypeCache} from "../ddic_type_cache";
import {IRegistry} from "../_iregistry";
import {AbstractObject} from "./_abstract_object";
import {IParseResult} from "./_iobject";

/** CDS simple type or CDS enumerated type, DEFINE TYPE */
export class CDSType extends AbstractObject {
  private tree: ExpressionNode | undefined = undefined;
  private resolving = false;
  private readonly typeCache = new DDICTypeCache();

  public getType(): string {
    return "DRTY";
  }

  public getAllowedNaming() {
    return {
      maxLength: 30,
      allowNamespace: true,
    };
  }

  public setDirty(): void {
    this.typeCache.clear();
    super.setDirty();
  }

  /** only the lookup state of the last type built, the type is built on every read */
  public getDDICTypeCache(): DDICTypeCache {
    return this.typeCache;
  }

  public hasParserError(): boolean {
    return this.getTree() === undefined;
  }

  public parse(): IParseResult {
    if (this.isDirty() === false) {
      return {updated: false, runtime: 0};
    }

    const start = Date.now();
    this.tree = new CDSParser().parseType(this.findSourceFile());

    this.dirty = false;
    return {updated: true, runtime: Date.now() - start};
  }

  public getTree() {
    this.parse();
    return this.tree;
  }

  public findSourceFile() {
    return this.getFiles().find(f => f.getFilename().endsWith(".acds"));
  }

  /** a simple type is typed by a built-in type, a data element or another simple type, an enumerated type is void */
  public parseType(reg: IRegistry): AbstractType {
    const typeNode = this.getTree()?.findDirectExpression(CDSTypeExpression);
    if (typeNode === undefined) {
      return new UnknownType("DRTY " + this.getName() + ", parser error");
    } else if (this.tree?.findDirectExpression(CDSEnumeration) !== undefined) {
      reg.getDDICReferences().setUsing(this, []);
      return VoidType.get("DRTY:enum:" + this.getName());
    } else if (this.resolving === true) {
      return new UnknownType("DRTY " + this.getName() + ", typed by itself");
    }

    this.resolving = true;
    try {
      const ddic = new DDIC(reg);
      const lookup = resolveCDSType(ddic, typeNode.concatTokens().replace(/ /g, ""), this.getName());
      reg.getDDICReferences().setUsing(this, lookup.object ? [{object: lookup.object}] : []);
      return this.typeCache.set(cloneType(lookup.type, this.getName()), ddic, false);
    } finally {
      this.resolving = false;
    }
  }
}
