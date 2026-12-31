import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Comment, Empty, MacroCall} from "../abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScope, ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {MethodDefinition} from "../abap/types/method_definition";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {ObjectReferenceType, VoidType} from "../abap/types/basic";
import {VirtualPosition} from "../virtual_position";
import {findClosing} from "./_statement_blocks";

export class CheckErrorParameterConf extends BasicRuleConfig {
  /** Pattern for the name of the EXPORTING parameter that returns the error, eg. "^E_ERROR$", case insensitive.
   * Nothing is reported if it is empty */
  public parameterName: string = "";
  /** Optional pattern for the type of the parameter, eg. "^ZCL_ERROR$", case insensitive. For references it is matched
   * against the name of the class or interface. Every type is accepted if it is empty */
  public parameterType: string = "";
}

interface IMethodCall {
  name: AbstractToken;
  method: MethodDefinition;
  /** the parameters passed, undefined if there are none or if they are passed without keywords */
  parameters: ExpressionNode | undefined;
}

export class CheckErrorParameter implements IRule {
  private reg: IRegistry;
  private conf = new CheckErrorParameterConf();
  private namePattern: RegExp;
  private typePattern: RegExp | undefined;

  public getMetadata(): IRuleMetadata {
    return {
      key: "check_error_parameter",
      title: "Check error parameter",
      shortDescription: `Checks that an error returned in an EXPORTING parameter is taken and tested by the caller`,
      extendedInformation: `For code that returns errors as values: a method that can fail has an EXPORTING parameter for the
error, which is bound if something went wrong. Nothing in ABAP makes the caller look at it.

The rule reports nothing until the option parameterName is set, eg. to "^E_ERROR$".

The statement run after the call must be an IF with a condition that tests the variable with IS BOUND, IS NOT BOUND, IS INITIAL
or IS NOT INITIAL. After the last statement of a branch this is the statement after the end of the block. No test is needed if the
method ends after the call, and the error is passed on in the error parameter of the method itself.

Not checked: dynamic calls, calls in macros, and function modules.`,
      tags: [],
      badExample: `me->read( EXPORTING i_name = l_name
          IMPORTING e_text = l_text ).

me->read( EXPORTING i_name  = l_name
          IMPORTING e_text  = l_text
                    e_error = l_error ).
me->parse( l_text ).`,
      goodExample: `me->read( EXPORTING i_name  = l_name
          IMPORTING e_text  = l_text
                    e_error = l_error ).
IF l_error IS BOUND.
  e_error = l_error.
  RETURN.
ENDIF.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CheckErrorParameterConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject) || !this.conf.parameterName) {
      return [];
    }
    this.namePattern = new RegExp(this.conf.parameterName, "i");
    this.typePattern = this.conf.parameterType ? new RegExp(this.conf.parameterType, "i") : undefined;

    const spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;
    const methods = new Map<string, MethodDefinition>();
    this.collectMethods(spaghetti.getTop(), methods);
    if (methods.size === 0) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      const statements = file.getStatements();
      for (let i = 0; i < statements.length; i++) {
        if (statements[i].getFirstToken().getStart() instanceof VirtualPosition) {
          continue; // code in macros
        }
        for (const call of this.listCalls(statements[i], file, methods)) {
          issues.push(...this.checkCall(call, i, file, spaghetti));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  /** the methods with an error parameter, by the position of the method name in the call */
  private collectMethods(node: ISpaghettiScopeNode, methods: Map<string, MethodDefinition>) {
    for (const reference of node.getData().references) {
      if (reference.referenceType === ReferenceType.MethodReference
          && reference.resolved instanceof MethodDefinition
          && this.errorParameters(reference.resolved).length > 0) {
        methods.set(this.positionKey(reference.position.getFilename(), reference.position.getToken()), reference.resolved);
      }
    }
    for (const child of node.getChildren()) {
      this.collectMethods(child, methods);
    }
  }

  private positionKey(filename: string, token: AbstractToken): string {
    return token.getRow() + "," + token.getCol() + "," + filename;
  }

  private errorParameters(method: MethodDefinition): TypedIdentifier[] {
    return method.getParameters().getExporting().filter(p => this.isErrorParameter(p));
  }

  private isErrorParameter(parameter: TypedIdentifier): boolean {
    if (this.namePattern.test(parameter.getName().replace(/^!/, "")) === false) {
      return false;
    } else if (this.typePattern === undefined) {
      return true;
    }
    const type = parameter.getType();
    let name = type.getQualifiedName();
    if (type instanceof ObjectReferenceType) {
      name = type.getIdentifierName();
    } else if (type instanceof VoidType) {
      name = type.getVoided();
    }
    return name !== undefined && this.typePattern.test(name);
  }

  private listCalls(statement: StatementNode, file: ABAPFile, methods: Map<string, MethodDefinition>): IMethodCall[] {
    const ret: IMethodCall[] = [];
    const add = (name: AbstractToken | undefined, body: ExpressionNode | undefined) => {
      const method = name ? methods.get(this.positionKey(file.getFilename(), name)) : undefined;
      if (name !== undefined && method !== undefined) {
        ret.push({name, method, parameters: body?.findDirectExpression(Expressions.MethodParameters)});
      }
    };

    // CALL METHOD, the name of the method is the last part of the source, there is no body without parameters
    const body = statement.findDirectExpression(Expressions.MethodCallBody);
    if (statement.get() instanceof Statements.Call && body?.findDirectTokenByText("PARAMETER-TABLE") === undefined) {
      add(statement.findDirectExpression(Expressions.MethodSource)?.getLastToken(),
          body?.findDirectExpression(Expressions.MethodCallParam) ?? body);
    }

    for (const call of statement.findAllExpressionsRecursive(Expressions.MethodCall)) {
      add(call.findDirectExpression(Expressions.MethodName)?.getFirstToken(),
          call.findDirectExpression(Expressions.MethodCallParam));
    }
    return ret;
  }

  private checkCall(call: IMethodCall, index: number, file: ABAPFile, spaghetti: ISpaghettiScope): Issue[] {
    const issues: Issue[] = [];
    const list = call.parameters?.findExpressionAfterToken("IMPORTING");
    for (const parameter of this.errorParameters(call.method)) {
      const name = parameter.getName().replace(/^!/, "").toLowerCase();
      const passed = list?.findDirectExpressions(Expressions.ParameterT).find(p =>
        p.getFirstToken().getStr().replace(/^!/, "").toLowerCase() === name);
      const target = passed?.findDirectExpression(Expressions.Target);
      if (passed === undefined || target === undefined) {
        const message = `Take the error returned in parameter "${name}" of method "${call.name.getStr()}"`;
        issues.push(Issue.atToken(file, call.name, message, this.getMetadata().key, this.conf.severity));
      } else if (this.isHandled(target, index, file, spaghetti) === false) {
        const message = `Test the error returned in parameter "${name}" of method "${call.name.getStr()}" in the next statement`;
        issues.push(Issue.atToken(file, passed.getFirstToken(), message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  private isHandled(target: ExpressionNode, index: number, file: ABAPFile, spaghetti: ISpaghettiScope): boolean {
    const statements = file.getStatements();
    const inline = target.findDirectExpression(Expressions.InlineData)?.findDirectExpression(Expressions.TargetField);
    const variable = this.normalize(inline ?? target);

    const next = this.nextStatement(index, statements);
    if (next?.get() instanceof Statements.If && this.tests(next, variable)) {
      return true;
    }

    const ends = statements[index].get() instanceof Statements.Return
      || next?.get() instanceof Statements.EndMethod
      // RETURN with a value could change the error
      || (next?.get() instanceof Statements.Return && next.findDirectExpression(Expressions.Source) === undefined);
    return ends && this.isOwnErrorParameter(target, variable, file, spaghetti);
  }

  private normalize(node: ExpressionNode): string {
    return node.concatTokens().replace(/^!/, "").toUpperCase();
  }

  /** the condition of the IF contains "variable IS [NOT] BOUND" or "variable IS [NOT] INITIAL" */
  private tests(statement: StatementNode, variable: string): boolean {
    for (const compare of statement.findAllExpressions(Expressions.Compare)) {
      const source = compare.findDirectExpression(Expressions.Source);
      const keywords = compare.getChildren().filter(c => c instanceof TokenNode).map(c => c.concatTokens().toUpperCase());
      if (source !== undefined
          && this.normalize(source) === variable
          && (keywords.includes("BOUND") || keywords.includes("INITIAL"))) {
        return true;
      }
    }
    return false;
  }

  private isOwnErrorParameter(target: ExpressionNode, variable: string, file: ABAPFile, spaghetti: ISpaghettiScope): boolean {
    if (target.getFirstToken() !== target.getLastToken()) {
      return false;
    }
    const scope = spaghetti.lookupPosition(target.getFirstToken().getStart(), file.getFilename());
    const found = scope?.findVariable(variable);
    return found !== undefined
      && found.getMeta().includes(IdentifierMeta.MethodExporting)
      && this.isErrorParameter(found);
  }

  /** the statement run after the one at the index, blocks ending behind it are left */
  private nextStatement(index: number, statements: readonly StatementNode[]): StatementNode | undefined {
    for (let i = index + 1; i < statements.length; i++) {
      const get = statements[i].get();
      if (get instanceof Comment
          || get instanceof Empty
          || get instanceof MacroCall // followed by the statements of the macro
          || get instanceof Statements.EndIf
          || get instanceof Statements.EndCase
          || get instanceof Statements.EndTry
          || get instanceof Statements.EndTestSeam) {
        continue;
      }

      // the other branches are not run after this one
      let closing: number | undefined;
      if (get instanceof Statements.Else || get instanceof Statements.ElseIf) {
        closing = findClosing(i, statements, [Statements.If], Statements.EndIf, true);
      } else if (get instanceof Statements.When
          || get instanceof Statements.WhenOthers
          || get instanceof Statements.WhenType) {
        closing = findClosing(i, statements, [Statements.Case, Statements.CaseType], Statements.EndCase, true);
      } else if (get instanceof Statements.Catch || get instanceof Statements.Cleanup) {
        closing = findClosing(i, statements, [Statements.Try], Statements.EndTry, true);
      } else {
        return statements[i];
      }
      if (closing === undefined) {
        return undefined;
      }
      i = closing;
    }
    return undefined;
  }

}
