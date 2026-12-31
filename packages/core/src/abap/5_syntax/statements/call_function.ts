import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {FieldChain} from "../expressions/field_chain";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {FunctionParameters} from "../expressions/function_parameters";
import {MethodCallBody} from "../expressions/method_call_body";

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

    // RFC takes PARAMETER-TABLE and EXCEPTION-TABLE from 7.57 on, the statement does not activate before:
    // "Use of PARAMETER-TABLE and EXCEPTION-TABLE is not allowed in RFC and bgRFC" - the lexer splits
    // PARAMETER-TABLE into PARAMETER, a dash and TABLE, in the static list they are no direct tokens
    if (node.findDirectExpression(Expressions.Destination) !== undefined
        && (node.findDirectTokenByText("PARAMETER") !== undefined
          || node.findDirectTokenByText("EXCEPTION") !== undefined)
        && !releaseAtLeast(input.scope.getRelease(), Release.v757)
        && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
        && !input.scope.getOpenABAP()) {
      const message = "PARAMETER-TABLE and EXCEPTION-TABLE in RFC require 7.57";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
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
      FunctionParameters.runSyntax(fp, input);
    }
  }
}
