import {Issue} from "../issue";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {DataDefinition} from "../objects";
import {CDSDefineAbstract, CDSDefineCustom, CDSDefineExternalEntity, CDSDefineHierarchy, CDSDefineProjection, CDSDefineTableEntity, CDSDefineTableFunction, CDSElement, CDSExtendView, CDSSelect, CDSTableField} from "../cds/expressions";
import {ExpressionNode} from "../abap/nodes/expression_node";
import {TokenNode} from "../abap/nodes/token_node";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";

const DEFINITIONS = [
  CDSDefineAbstract,
  CDSDefineCustom,
  CDSDefineExternalEntity,
  CDSDefineHierarchy,
  CDSDefineProjection,
  CDSDefineTableEntity,
  CDSDefineTableFunction,
  CDSExtendView,
];

export class CDSMaxOneColumnPerLineConf extends BasicRuleConfig {
}

export class CDSMaxOneColumnPerLine implements IRule {
  private conf = new CDSMaxOneColumnPerLineConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "cds_max_one_column_per_line",
      title: "CDS Max One Column Per Line",
      shortDescription: `Keep max one CDS column definition per line`,
      tags: [RuleTag.SingleFile, RuleTag.Whitespace],
      badExample: `define view entity test as select from source
{
  key id, name
}`,
      goodExample: `define view entity test as select from source
{
  key id,
  name
}`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CDSMaxOneColumnPerLineConf) {
    this.conf = conf;
  }

  public initialize(_reg: IRegistry): IRule {
    return this;
  }

  public run(o: IObject): Issue[] {
    if (o.getType() !== "DDLS" || !(o instanceof DataDefinition)) {
      return [];
    }

    const tree = o.getTree();
    if (tree === undefined) {
      return [];
    }

    const file = o.findSourceFile();
    if (file === undefined) {
      return [];
    }

    const message = "Keep max one column definition per line";
    return this.findColumnLists(tree)
      .flatMap(list => this.findColumnsOnSharedLine(list))
      .map(token => Issue.atToken(file, token, message, this.getMetadata().key, this.getConfig().severity));
  }

  private findColumnLists(tree: ExpressionNode): readonly ExpressionNode[] {
    return DEFINITIONS.some(type => tree.get() instanceof type) ? [tree] : tree.findAllExpressionsRecursive(CDSSelect);
  }

  /** first tokens of the columns that start on the line where the column before ends */
  private findColumnsOnSharedLine(list: ExpressionNode): AbstractToken[] {
    const ret: AbstractToken[] = [];
    let insideBraces = false;
    let insideColumn = false;
    let previous: AbstractToken | undefined = undefined;

    for (const child of list.getChildren()) {
      const text = child instanceof TokenNode ? child.concatTokens() : "";
      if (text === "{" || text === "}") {
        insideBraces = text === "{";
        insideColumn = false;
        previous = undefined;
      } else if (text === "," || text === ";") {
        insideColumn = false;
      } else if (insideBraces || child.get() instanceof CDSElement) {
        const first = child.getFirstToken();
        if (!insideColumn && previous?.getRow() === first.getRow()) {
          ret.push(first);
        }
        insideColumn = !(child.get() instanceof CDSTableField);
        previous = child.getLastToken();
      }
    }

    return ret;
  }

}
