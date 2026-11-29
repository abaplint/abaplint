import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {
  CDSParameter, CDSParameterFinding, findEntityParameters, findSystemField, matchParameters, missingParameterMessage,
  SuppliedParameter, unknownParameterMessage,
} from "../../../cds/_parameters";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {DatabaseTableSource} from "./database_table";
import {FieldChain} from "./field_chain";

export class SQLCDSParameters {

  /** from is a SQLFromSource, found the object of its database table */
  public static runSyntax(from: ExpressionNode, found: DatabaseTableSource, input: SyntaxInput): void {
    this.checkValues(from, input);

    const dbtab = from.findDirectExpression(Expressions.DatabaseTable);
    if (dbtab === undefined) {
      return;
    }
    const name = dbtab.concatTokens();
    const declared = findEntityParameters(found, name);
    if (declared === undefined) {
      return;
    }
    const fields = from.findDirectExpression(Expressions.SQLCDSParameters)?.findDirectExpressions(Expressions.Field) || [];
    const match = matchParameters(declared, fields.map(f => ({node: f, name: f.concatTokens()})));

    // like the ABAP syntax check, only the first problem is reported
    const finding = this.checkSupplied(match.supplied, name, declared) || this.checkMissing(match.missing, name, dbtab);
    if (finding !== undefined) {
      input.issues.push(syntaxIssue(input, finding.token, finding.message));
    }
  }

  /** actual parameters, also of path expressions */
  private static checkValues(from: ExpressionNode, input: SyntaxInput): void {
    for (const parameters of from.findAllExpressions(Expressions.SQLCDSParameters)) {
      for (const chain of parameters.findDirectExpressions(Expressions.FieldChain)) {
        FieldChain.runSyntax(chain, input, ReferenceType.DataReadReference);
      }
    }
  }

  /** each supplied name is declared, the client is passed implicitly */
  private static checkSupplied(supplied: SuppliedParameter<ExpressionNode>[], name: string,
                               declared: readonly CDSParameter[]): CDSParameterFinding | undefined {
    for (const s of supplied) {
      if (s.declaration === undefined) {
        return {token: s.node.getFirstToken(), message: unknownParameterMessage(s.name, name, declared)};
      } else if (findSystemField(s.declaration) === "#CLIENT") {
        return {token: s.node.getFirstToken(),
          message: `CDS parameter "${s.name}" is passed the client implicitly, it cannot be supplied`};
      }
    }
    return undefined;
  }

  /** a parameter annotated with @Environment.systemField is passed the system field when not supplied */
  private static checkMissing(missing: CDSParameter[], name: string, dbtab: ExpressionNode): CDSParameterFinding | undefined {
    const required = missing.find(d => findSystemField(d) === undefined);
    return required === undefined ? undefined : {token: dbtab.getFirstToken(), message: missingParameterMessage(required, name)};
  }

}
