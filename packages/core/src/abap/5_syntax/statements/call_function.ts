import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {FieldChain} from "../expressions/field_chain";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {LanguageVersion} from "../../../version";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {FunctionParameters} from "../expressions/function_parameters";
import {MethodCallBody} from "../expressions/method_call_body";
import {FunctionModuleDefinition} from "../../types";

export class CallFunction implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    // todo, lots of work here, similar to receive.ts

    const name = node.findFirstExpression(Expressions.FunctionName);
    const chain = name?.findFirstExpression(Expressions.FieldChain);
    if (chain) {
      FieldChain.runSyntax(chain, input, ReferenceType.DataReadReference);
    } else if (input.scope.getLanguageVersion() === LanguageVersion.Cloud
        && node.findDirectExpression(Expressions.Destination) === undefined) {
      const functionName = name?.concatTokens().replace(/'/g, "");
      if (input.scope.findFunctionModule(functionName) === undefined) {
        const message = `Function module "${functionName}" not found/released`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    for (const s of node.findDirectExpressions(Expressions.SimpleSource2)) {
      Source.runSyntax(s, input);
    }
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }
    MethodCallBody.checkTableOperands(node, input);
    for (const d of node.findDirectExpressions(Expressions.Destination)) {
      const source = d.findFirstExpression(Expressions.Source);
      if (source) {
        Source.runSyntax(source, input);
      }
    }

    const fp = node.findDirectExpression(Expressions.FunctionParameters);
    if (fp) {
      FunctionParameters.runSyntax(fp, input, this.findLocalCall(node, input));
    }
  }

  /** the function module of a plain call by a literal name, if it is in the registry. A call by a
   *  variable is not checked, nor an RFC, update or background call, which pass the parameters differently */
  private findLocalCall(node: StatementNode, input: SyntaxInput): FunctionModuleDefinition | undefined {
    const name = node.findDirectExpression(Expressions.FunctionName);
    if (name === undefined
        || name.findFirstExpression(Expressions.FieldChain) !== undefined
        || node.findDirectExpression(Expressions.Destination) !== undefined
        || node.findDirectTokenByText("IN") !== undefined
        || node.findDirectTokenByText("STARTING") !== undefined) {
      return undefined;
    }
    return input.scope.findFunctionModule(name.concatTokens().replace(/'/g, ""));
  }
}
