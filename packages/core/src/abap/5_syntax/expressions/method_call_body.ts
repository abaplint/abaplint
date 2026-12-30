import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../nodes";
import {ISuppliedParameter, MethodParameters} from "./method_parameters";
import {IMethodDefinition} from "../../types/_method_definition";
import {VoidType} from "../../types/basic/void_type";
import {Source} from "./source";
import {MethodCallParam} from "./method_call_param";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class MethodCallBody {

  /** returns the actual parameters of EXPORTING, IMPORTING, CHANGING and RECEIVING */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput,
                          method: IMethodDefinition | VoidType): readonly ISuppliedParameter[] {
    const parameters = node.findDirectExpression(Expressions.MethodParameters);
    const supplied = parameters ? new MethodParameters().runSyntax(parameters, input, method) : [];

    const param = node.findDirectExpression(Expressions.MethodCallParam);
    if (param) {
      MethodCallParam.runSyntax(param, input, method);
    }

    // for PARAMETER-TABLE and EXCEPTION-TABLE
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }
    MethodCallBody.checkTableOperands(node, input);
    return supplied;
  }

  /** PARAMETER-TABLE and EXCEPTION-TABLE take a data object - a variable, a field symbol, a dereference,
   *  a component - the system refuses a constructor expression or a method call there:
   *  "." or "EXCEPTION-TABLE ..." expected after "VALUE" */
  public static checkTableOperands(node: ExpressionNode | StatementNode, input: SyntaxInput): void {
    // the lexer splits PARAMETER-TABLE into PARAMETER, a dash and TABLE
    const children = node.getChildren();
    for (let i = 3; i < children.length; i++) {
      const operand = children[i];
      if (!(operand instanceof ExpressionNode) || !(operand.get() instanceof Expressions.Source)
          || !(children[i - 1] instanceof TokenNode) || children[i - 1].concatTokens().toUpperCase() !== "TABLE"
          || children[i - 2].concatTokens() !== "-") {
        continue;
      }
      const name = children[i - 3].concatTokens().toUpperCase() + "-TABLE";
      if (name !== "PARAMETER-TABLE" && name !== "EXCEPTION-TABLE") {
        continue;
      }
      // a field chain, optionally dereferenced: lt_tab, <tab>, ls_s-tab, lr_tab->*
      const operandChildren = operand.getChildren();
      const dataObject = operandChildren[0]?.get() instanceof Expressions.FieldChain
        && (operandChildren.length === 1
          || (operandChildren.length === 2 && operandChildren[1].get() instanceof Expressions.Dereference));
      if (dataObject === false) {
        const message = name + " expects a data object, not an expression";
        input.issues.push(syntaxIssue(input, operand.getFirstToken(), message));
      }
    }
  }

}