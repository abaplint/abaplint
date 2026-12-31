import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {UnknownType, VoidType} from "../abap/types/basic";
import {cloneType} from "../abap/types/basic/_clone_type";
import {CDSParser} from "../cds/cds_parser";
import {resolveCDSType} from "../cds/_cds_types";
import {CDSEnumeration, CDSType as CDSTypeExpression} from "../cds/expressions";
import {DDIC} from "../ddic";
import {IRegistryLookup} from "../_iregistry";
import {AbstractObject} from "./_abstract_object";
import {IParseResult} from "./_iobject";

/** CDS simple type or CDS enumerated type, DEFINE TYPE */
export class CDSType extends AbstractObject {
  private tree: ExpressionNode | undefined = undefined;
  private resolving = false;

  public getType(): string {
    return "DRTY";
  }

  public getAllowedNaming() {
    return {
      maxLength: 30,
      allowNamespace: true,
    };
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
  public parseType(reg: IRegistryLookup): AbstractType {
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
      const lookup = resolveCDSType(new DDIC(reg), typeNode.concatTokens().replace(/ /g, ""), this.getName());
      reg.getDDICReferences().setUsing(this, lookup.object ? [{object: lookup.object}] : []);
      return cloneType(lookup.type, this.getName());
    } finally {
      this.resolving = false;
    }
  }
}
