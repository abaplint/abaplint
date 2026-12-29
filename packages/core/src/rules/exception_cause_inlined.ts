import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper, IEdit} from "../edit_helper";
import {ExpressionNode} from "../abap/nodes/expression_node";
import {StatementNode} from "../abap/nodes/statement_node";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {Class} from "../objects";
import {InfoClassDefinition, MethodParameterDirection} from "../abap/4_file_information/_abap_file_information";
import * as Structures from "../abap/3_structures/structures";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";

export class ExceptionCauseInlinedConf extends BasicRuleConfig {
}

interface IRaise {
  /** node reported */
  node: StatementNode | ExpressionNode;
  /** name of the raised exception class */
  className: string;
  /** tokens of the arguments of the new exception */
  tokens: readonly AbstractToken[];
  /** named parameters, if any */
  parameters: ExpressionNode | undefined;
}

export class ExceptionCauseInlined extends ABAPRule {
  private conf = new ExceptionCauseInlinedConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "exception_cause_inlined",
      title: "Exception cause inlined",
      shortDescription: `Reports a raise in a CATCH block that takes the caught exception's text but not the exception as previous`,
      extendedInformation: `The text is all that is left of the cause: its class, raise position, attributes and own previous chain are lost
for every handler which renders the exception chain. Pass the caught exception as "previous" instead.

Checked inside "CATCH ... INTO x": RAISE EXCEPTION TYPE, RAISE EXCEPTION NEW and THROW, whose arguments contain
x->get_text( ) or x->get_longtext( ), also in a string template or a concatenation. A variable assigned from x in the
CATCH block counts as x.

Not reported: "previous" is x; the text is used in anything but the arguments of a new exception; RAISE EXCEPTION of an
existing object; a class known not to have a "previous" constructor parameter; a class in the error namespace which is not
found. Void classes are assumed to have a "previous" parameter, as the standard exception classes do.`,
      tags: [RuleTag.Quickfix],
      badExample: `TRY.
    something( ).
  CATCH cx_root INTO DATA(lx_error).
    RAISE EXCEPTION TYPE zcx_error
      EXPORTING
        text = |Failed: { lx_error->get_text( ) }|.
ENDTRY.`,
      goodExample: `TRY.
    something( ).
  CATCH cx_root INTO DATA(lx_error).
    RAISE EXCEPTION TYPE zcx_error
      EXPORTING
        text     = |Failed|
        previous = lx_error.
ENDTRY.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ExceptionCauseInlinedConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    const stru = file.getStructure();
    if (stru === undefined) {
      return [];
    }

    for (const catchStruct of stru.findAllStructures(Structures.Catch)) {
      const catchStatement = catchStruct.findDirectStatement(Statements.Catch);
      const target = catchStatement?.findDirectExpression(Expressions.Target);
      const caught = target?.findFirstExpression(Expressions.TargetField);
      if (target === undefined || caught === undefined || target.getChildren().length !== 1) {
        continue;
      }
      const caughtName = caught.getFirstToken().getStr();

      const statements = catchStruct.findAllStatementNodes();
      const names = this.findAliases(caughtName, statements);

      for (const statement of statements) {
        for (const raise of this.findRaises(statement)) {
          if (this.containsText(raise.tokens, names) === false
              || this.passesPrevious(raise.parameters, names) === true
              || this.hasPrevious(raise.className, file) === false) {
            continue;
          }

          const message = `Text of caught exception ${caughtName} inlined into a new exception, pass ${caughtName} as previous`;
          const fix = this.buildFix(file, raise, caughtName);
          if (raise.node instanceof StatementNode) {
            issues.push(Issue.atStatement(file, raise.node, message, this.getMetadata().key, this.conf.severity, fix));
          } else {
            issues.push(Issue.atRange(file, raise.node.getFirstToken().getStart(), raise.node.getLastToken().getEnd(),
                                      message, this.getMetadata().key, this.conf.severity, fix));
          }
        }
      }
    }

    return issues;
  }

  /** the caught variable plus the variables assigned from it in the CATCH block, upper case */
  private findAliases(caughtName: string, statements: readonly StatementNode[]): Set<string> {
    const names = new Set<string>([caughtName.toUpperCase()]);
    let added = true;
    while (added === true) {
      added = false;
      for (const statement of statements) {
        if (!(statement.get() instanceof Statements.Move)) {
          continue;
        }
        const targets = statement.findDirectExpressions(Expressions.Target);
        const source = statement.findDirectExpression(Expressions.Source);
        if (targets.length !== 1 || source === undefined || names.has(source.concatTokens().toUpperCase()) === false) {
          continue;
        }
        const target = targets[0];
        const field = target.findFirstExpression(Expressions.TargetField);
        if (field === undefined || target.getChildren().length !== 1) {
          continue;
        }
        const name = field.getFirstToken().getStr().toUpperCase();
        if (names.has(name) === false) {
          names.add(name);
          added = true;
        }
      }
    }
    return names;
  }

  private findRaises(statement: StatementNode): IRaise[] {
    const ret: IRaise[] = [];

    if (statement.get() instanceof Statements.Raise) {
      const className = statement.findDirectExpression(Expressions.ClassName);
      if (className !== undefined) {
        // RAISE EXCEPTION TYPE
        const tokens = statement.getTokens();
        ret.push({
          node: statement,
          className: className.concatTokens(),
          tokens: tokens.slice(tokens.indexOf(className.getFirstToken()) + 1),
          parameters: statement.findDirectExpression(Expressions.ParameterListS),
        });
      } else {
        // RAISE EXCEPTION NEW
        const source = statement.findDirectExpression(Expressions.Source);
        const chain = source?.findDirectExpression(Expressions.MethodCallChain);
        const newObject = chain?.findDirectExpression(Expressions.NewObject);
        const typeName = newObject?.findDirectExpression(Expressions.TypeNameOrInfer)?.findDirectExpression(Expressions.TypeName);
        if (source?.getChildren().length === 1 && chain?.getChildren().length === 1
            && newObject !== undefined && typeName !== undefined) {
          ret.push({
            node: statement,
            className: typeName.concatTokens(),
            tokens: newObject.getTokens(),
            parameters: newObject.findDirectExpression(Expressions.ParameterListS),
          });
        }
      }
    }

    for (const thr of statement.findAllExpressions(Expressions.Throw)) {
      const className = thr.findDirectExpression(Expressions.ClassName);
      if (className === undefined) {
        continue;
      }
      ret.push({
        node: thr,
        className: className.concatTokens(),
        tokens: thr.getTokens(),
        parameters: thr.findDirectExpression(Expressions.ParameterListS),
      });
    }

    return ret;
  }

  /** a token sequence "x->get_text(" or "x->get_longtext(" */
  private containsText(tokens: readonly AbstractToken[], names: Set<string>): boolean {
    for (let i = 0; i < tokens.length - 3; i++) {
      if (this.isVariable(tokens, i, names)
          && tokens[i + 1].getStr() === "->"
          && ["GET_TEXT", "GET_LONGTEXT"].includes(tokens[i + 2].getStr().toUpperCase())
          && tokens[i + 3].getStr().startsWith("(")) {
        return true;
      }
    }
    return false;
  }

  /** the PREVIOUS parameter refers to the caught exception itself, not to one of its components */
  private passesPrevious(parameters: ExpressionNode | undefined, names: Set<string>): boolean {
    for (const parameter of parameters?.findDirectExpressions(Expressions.ParameterS) || []) {
      if (parameter.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase() !== "PREVIOUS") {
        continue;
      }
      const tokens = parameter.findDirectExpression(Expressions.Source)?.getTokens() || [];
      for (let i = 0; i < tokens.length; i++) {
        const next = tokens[i + 1]?.getStr();
        if (this.isVariable(tokens, i, names) && next !== "->" && next !== "-") {
          return true;
        }
      }
    }
    return false;
  }

  private isVariable(tokens: readonly AbstractToken[], index: number, names: Set<string>): boolean {
    const before = tokens[index - 1]?.getStr();
    return names.has(tokens[index].getStr().toUpperCase())
      && before !== "->" && before !== "=>" && before !== "-" && before !== "~";
  }

  /** false only when the class is known and its constructor has no PREVIOUS parameter */
  private hasPrevious(className: string, file: ABAPFile): boolean {
    let name: string | undefined = className;
    for (let depth = 0; depth < 20 && name !== undefined; depth++) {
      const def = this.findClassDefinition(name, file);
      if (def === undefined) {
        // void classes are assumed to have a PREVIOUS parameter, unknown classes are not checked
        return this.reg.inErrorNamespace(name) === false;
      }
      const constructor = def.methods.find(m => m.name.toUpperCase() === "CONSTRUCTOR");
      if (constructor !== undefined) {
        return constructor.parameters.some(p => p.direction === MethodParameterDirection.Importing
          && p.name.toUpperCase() === "PREVIOUS");
      }
      name = def.superClassName;
    }
    return false;
  }

  private findClassDefinition(name: string, file: ABAPFile): InfoClassDefinition | undefined {
    const local = file.getInfo().getClassDefinitionByName(name);
    if (local !== undefined) {
      return local;
    }
    const global = this.reg.getObject("CLAS", name);
    if (global instanceof Class) {
      return global.getClassDefinition();
    }
    return undefined;
  }

  /** adds "previous = x" to the named parameters, only when there is no PREVIOUS parameter yet */
  private buildFix(file: ABAPFile, raise: IRaise, caughtName: string): IEdit | undefined {
    if (raise.parameters === undefined) {
      return undefined;
    }
    for (const parameter of raise.parameters.findDirectExpressions(Expressions.ParameterS)) {
      if (parameter.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase() === "PREVIOUS") {
        return undefined;
      }
    }
    return EditHelper.insertAt(file, raise.parameters.getLastToken().getEnd(), " previous = " + caughtName);
  }
}
