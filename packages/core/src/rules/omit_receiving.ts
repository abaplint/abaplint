import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPRule} from "./_abap_rule";
import {EditHelper, IEdit} from "../edit_helper";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {ABAPFile} from "../abap/abap_file";

export class OmitReceivingConf extends BasicRuleConfig {
}

export class OmitReceiving extends ABAPRule {
  private conf = new OmitReceivingConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "omit_receiving",
      title: "Omit RECEIVING",
      shortDescription: `Omit RECEIVING`,
      extendedInformation: `https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#omit-receiving`,
      tags: [RuleTag.Styleguide, RuleTag.SingleFile, RuleTag.Quickfix],
      badExample: `upload_pack(
  EXPORTING
    io_client       = lo_client
    iv_url          = iv_url
    iv_deepen_level = iv_deepen_level
    it_hashes       = lt_hashes
  RECEIVING
    rt_objects      = et_objects ).`,
      goodExample: `et_objects = upload_pack(
  io_client       = lo_client
  iv_url          = iv_url
  iv_deepen_level = iv_deepen_level
  it_hashes       = lt_hashes ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: OmitReceivingConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const issues: Issue[] = [];

    for (const statement of file.getStructure()?.findAllStatementNodes() || []) {
      for (const call of statement.findAllExpressions(Expressions.MethodCallParam)) {
        const parameters = call.findDirectExpression(Expressions.MethodParameters);
        const receiving = parameters?.findDirectTokenByText("RECEIVING");
        if (!parameters || !receiving || parameters.findDirectTokenByText("EXCEPTIONS")) {
          continue;
        }

        const fix = this.buildFix(file, statement, call, parameters);
        issues.push(Issue.atToken(file, receiving, "Omit RECEIVING", this.getMetadata().key, this.getConfig().severity, fix));
      }
    }

    return issues;
  }

  private buildFix(file: ABAPFile, statement: StatementNode, call: ExpressionNode, parameters: ExpressionNode): IEdit | undefined {
    const chain = statement.findDirectExpression(Expressions.MethodCallChain);
    const target = parameters.findDirectExpression(Expressions.ParameterT)?.findDirectExpression(Expressions.Target);
    if (!target || target.findFirstExpression(Expressions.TableExpression)
        || chain?.getLastToken() !== call.getLastToken() || statement.getColon()
        || statement.getPragmas().length > 0 || parameters.findDirectTokenByText("IMPORTING")
        || parameters.findDirectTokenByText("CHANGING")) {
      return undefined;
    }

    // Comments can be separate statements inside the ranges being removed.
    const rows = file.getRawRows().slice(call.getFirstToken().getRow() - 1, call.getLastToken().getRow());
    if (rows.some(row => row.startsWith("*") || row.includes('"'))) {
      return undefined;
    }

    const edits = [EditHelper.insertAt(file, statement.getStart(), target.concatTokens() + " = ")];
    const exporting = parameters.findDirectTokenByText("EXPORTING");
    const inputs = parameters.findDirectExpression(Expressions.ParameterListS);
    const start = call.getFirstToken().getEnd();
    if (exporting && inputs) {
      edits.push(EditHelper.deleteRange(file, start, exporting.getEnd()));
      edits.push(EditHelper.deleteRange(file, inputs.getLastToken().getEnd(), parameters.getLastToken().getEnd()));
    } else {
      edits.push(EditHelper.deleteRange(file, start, parameters.getLastToken().getEnd()));
    }
    // Apply the edits from right to left so earlier offsets stay valid.
    return EditHelper.mergeList(edits.reverse());
  }

}
