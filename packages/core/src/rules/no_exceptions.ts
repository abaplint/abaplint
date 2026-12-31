import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {Class, Program} from "../objects";
import {ABAPFile} from "../abap/abap_file";
import {InfoClassDefinition} from "../abap/4_file_information/_abap_file_information";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {StatementNode} from "../abap/nodes";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {MethodDefinition} from "../abap/types";
import {IncludeGraph} from "../utils/include_graph";
import {Position} from "../position";
import {positionKey} from "./_type_lookup";
import {UncaughtException, UncaughtExceptionConf} from "./uncaught_exception";
import {UnhandledClassicException, UnhandledClassicExceptionConf} from "./unhandled_classic_exception";

export class NoExceptionsConf extends BasicRuleConfig {
  /** Switches the rule on, nothing is reported if it is false */
  public enabled: boolean = false;
  /** Patterns for the names of interfaces and classes whose methods may raise, eg. "^IF_", case insensitive. A method that
   * is declared there, also when it is implemented or redefined in another class, may raise the exceptions of its declaration */
  public allowRaisingIn: string[] = [];
}

const PREDEFINED = ["CX_ROOT", "CX_STATIC_CHECK", "CX_DYNAMIC_CHECK", "CX_NO_CHECK"];

interface IMethod {
  start: Position;
  end: Position;
  statements: StatementNode[];
  /** may raise what is declared, always false if allowRaisingIn does not match */
  allowed: boolean;
  /** undefined if not allowed, or if the declaration is not found */
  definition: MethodDefinition | undefined;
}

export class NoExceptions extends ABAPRule {
  private conf = new NoExceptionsConf();
  private patterns: RegExp[] = [];
  private graph: IncludeGraph | undefined;
  private uncaught: UncaughtException;
  private unhandledClassic: UnhandledClassicException;

  public getMetadata(): IRuleMetadata {
    return {
      key: "no_exceptions",
      title: "No exceptions",
      shortDescription: `Reports methods that raise exceptions or let exceptions of other code out`,
      extendedInformation: `For code that returns errors as values: an exception passes through a call without a mark at that line,
a returned error is visible at each call. Exceptions of other code are caught where that code is called.

The rule reports nothing until the option enabled is set. It is the opposite of the rule use_class_based_exceptions and of
what Clean ABAP recommends, see
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#prefer-exceptions-to-return-codes
The rule check_error_parameter checks that the returned errors are tested.

Reported in methods:
- RAISE EXCEPTION, RAISE of a classic exception, MESSAGE ... RAISING, and THROW in COND and SWITCH
- RAISING and EXCEPTIONS in the definition of the method
- calls whose declared exceptions are not caught, like the rule uncaught_exception, also for subclasses of CX_DYNAMIC_CHECK
and CX_NO_CHECK
- calls that do not handle all classic exceptions, like the rule unhandled_classic_exception with its default options

Not reported: RAISE EVENT, RAISE SHORTDUMP and THROW SHORTDUMP, and code outside of methods.

The calls are not checked if the code contains syntax errors.`,
      tags: [RuleTag.Syntax],
      badExample: `METHODS to_bytes
  IMPORTING i_text         TYPE string
  RETURNING VALUE(r_bytes) TYPE xstring
  RAISING   cx_static_check.`,
      goodExample: `METHODS to_bytes
  IMPORTING i_text  TYPE string
  EXPORTING e_bytes TYPE xstring
            e_error TYPE REF TO lcl_error.

METHOD to_bytes.
  CLEAR e_bytes.
  CLEAR e_error.
  TRY.
      e_bytes = cl_abap_conv_codepage=>create_out( )->convert( i_text ).
    CATCH cx_sy_conversion_codepage INTO DATA(l_exception).
      e_error = NEW lcl_error( l_exception ).
  ENDTRY.
ENDMETHOD.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: NoExceptionsConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    super.initialize(reg);
    this.graph = undefined;
    if (this.conf.enabled !== true) {
      return this;
    }
    this.patterns = (this.conf.allowRaisingIn ?? []).map(p => new RegExp(p, "i"));

    const uncaughtConf = new UncaughtExceptionConf();
    uncaughtConf.reportDynamic = true;
    uncaughtConf.reportNoCheck = true;
    this.uncaught = new UncaughtException();
    this.uncaught.setConfig(uncaughtConf);
    this.uncaught.initialize(reg);

    this.unhandledClassic = new UnhandledClassicException();
    this.unhandledClassic.setConfig(new UnhandledClassicExceptionConf());
    this.unhandledClassic.initialize(reg);
    return this;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): readonly Issue[] {
    if (this.conf.enabled !== true) {
      return [];
    }

    const issues = this.checkDefinitions(file);

    const methods = this.listMethods(file, obj);
    if (methods.length === 0) {
      return issues;
    }
    for (const method of methods) {
      for (const statement of method.statements) {
        issues.push(...this.checkStatement(statement, method, file));
      }
    }
    issues.push(...this.checkCalls(file, obj, methods));
    return issues;
  }

////////////////////////////////////////

  private issue(file: ABAPFile, start: Position, end: Position, message: string): Issue {
    return Issue.atRange(file, start, end, message, this.getMetadata().key, this.conf.severity);
  }

  private mayRaise(name: string | undefined): boolean {
    return name !== undefined && this.patterns.some(p => p.test(name));
  }

  /** RAISING and EXCEPTIONS in the definitions of the methods */
  private checkDefinitions(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    let owner: string | undefined;
    for (const statement of file.getStatements()) {
      const get = statement.get();
      if (get instanceof Statements.ClassDefinition) {
        owner = statement.findFirstExpression(Expressions.ClassName)?.concatTokens();
      } else if (get instanceof Statements.Interface) {
        owner = statement.findFirstExpression(Expressions.InterfaceName)?.concatTokens();
      } else if (get instanceof Statements.MethodDef && this.mayRaise(owner) === false) {
        const found = statement.findDirectExpression(Expressions.MethodDefRaising)
          ?? statement.findDirectExpression(Expressions.MethodDefExceptions);
        if (found !== undefined) {
          const token = found.getFirstToken();
          const name = statement.findDirectExpression(Expressions.MethodName)?.concatTokens();
          const message = `Method "${name}" declares exceptions with ${token.getStr().toUpperCase()}, return the error as a value`;
          issues.push(this.issue(file, token.getStart(), token.getEnd(), message));
        }
      }
    }
    return issues;
  }

  private listMethods(file: ABAPFile, obj: ABAPObject): IMethod[] {
    const definitions = this.patterns.length > 0 ? this.findDefinitions(file, obj) : new Map<string, MethodDefinition>();

    const ret: IMethod[] = [];
    let className = "";
    let current: {start: StatementNode, statements: StatementNode[]} | undefined;
    for (const statement of file.getStatements()) {
      const get = statement.get();
      if (get instanceof Statements.ClassImplementation) {
        className = statement.findFirstExpression(Expressions.ClassName)?.concatTokens() ?? "";
      } else if (get instanceof Statements.MethodImplementation) {
        current = {start: statement, statements: []};
      } else if (get instanceof Statements.EndMethod && current !== undefined) {
        const name = current.start.findFirstExpression(Expressions.MethodName)?.getFirstToken();
        const definition = name ? definitions.get(positionKey(name.getStart())) : undefined;
        const owners = definition ? [definition.getClassName()] : this.possibleOwners(className, name?.getStr() ?? "", file);
        ret.push({
          start: current.start.getStart(),
          end: statement.getEnd(),
          statements: current.statements,
          allowed: owners.some(o => this.mayRaise(o)),
          definition,
        });
        current = undefined;
      } else {
        current?.statements.push(statement);
      }
    }
    return ret;
  }

  /** where a method can be declared whose definition is not found, as an interface or superclass is not known */
  private possibleOwners(className: string, methodName: string, file: ABAPFile): string[] {
    if (methodName.includes("~")) {
      return [methodName.split("~")[0]];
    }
    const method = file.getInfo().getClassDefinitionByName(className)?.methods
      .find(m => m.name.toUpperCase() === methodName.toUpperCase());
    return method?.isRedefinition === true ? this.withSuperClasses(className, file).names.slice(1) : [className];
  }

  /** the class and its superclasses in upper case, complete if all of them are known */
  private withSuperClasses(className: string, file: ABAPFile): {names: string[], complete: boolean} {
    const names: string[] = [];
    let current: string | undefined = className.toUpperCase();
    while (current !== undefined && names.includes(current) === false) {
      names.push(current);
      const global = this.reg.getObject("CLAS", current);
      const info: InfoClassDefinition | undefined = file.getInfo().getClassDefinitionByName(current)
        ?? (global instanceof Class ? global.getMainABAPFile()?.getInfo().getClassDefinitionByName(current) : undefined);
      if (info === undefined) {
        return {names, complete: false};
      }
      current = info.superClassName?.toUpperCase();
    }
    return {names, complete: true};
  }

  /** the definitions of the methods implemented in the file, for a redefinition the original one, by the position of the name */
  private findDefinitions(file: ABAPFile, obj: ABAPObject): Map<string, MethodDefinition> {
    const ret = new Map<string, MethodDefinition>();
    const traverse = (node: ISpaghettiScopeNode) => {
      for (const r of node.getData().references) {
        if (r.referenceType === ReferenceType.MethodImplementationReference
            && r.position.getFilename() === file.getFilename()
            && r.resolved instanceof MethodDefinition) {
          ret.set(positionKey(r.position.getStart()), r.resolved);
        }
      }
      for (const child of node.getChildren()) {
        traverse(child);
      }
    };
    for (const main of this.findMainObjects(file, obj)) {
      traverse(new SyntaxLogic(this.reg, main).run().spaghetti.getTop());
    }
    return ret;
  }

  /** the object itself, or the objects that use the include program */
  private findMainObjects(file: ABAPFile, obj: ABAPObject): ABAPObject[] {
    if (!(obj instanceof Program) || obj.isInclude() === false) {
      return [obj];
    }
    this.graph ??= new IncludeGraph(this.reg);
    const ret: ABAPObject[] = [];
    for (const filename of this.graph.listMainForInclude(file.getFilename())) {
      const mainFile = this.reg.getFileByName(filename);
      const main = mainFile ? this.reg.findObjectForFile(mainFile) : undefined;
      if (main instanceof ABAPObject) {
        ret.push(main);
      }
    }
    return ret;
  }

  private checkStatement(statement: StatementNode, method: IMethod, file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const get = statement.get();

    if (get instanceof Statements.Raise || get instanceof Statements.Message) {
      const classic = statement.findDirectExpression(Expressions.ExceptionName)?.concatTokens();
      if (classic !== undefined) {
        if (this.mayRaiseClassic(classic, method) === false) {
          const message = `Classic exception "${classic}" raised, return the error as a value`;
          issues.push(this.issue(file, statement.getStart(), statement.getEnd(), message));
        }
      } else if (get instanceof Statements.Raise
          && statement.findDirectTokenByText("SHORTDUMP") === undefined
          && method.allowed === false) { // else see checkCalls()
        issues.push(this.issue(file, statement.getStart(), statement.getEnd(), "Exception raised, return the error as a value"));
      }
    }

    for (const node of statement.findAllExpressionsRecursive(Expressions.Throw)) {
      const name = node.findDirectExpression(Expressions.ClassName)?.concatTokens();
      if (node.findDirectTokenByText("SHORTDUMP") === undefined
          && this.mayThrow(name, method, file) === false) {
        const token = node.getFirstToken();
        const message = `Exception "${name}" raised with THROW, return the error as a value`;
        issues.push(this.issue(file, token.getStart(), token.getEnd(), message));
      }
    }

    return issues;
  }

  private mayRaiseClassic(name: string, method: IMethod): boolean {
    return method.allowed
      && (method.definition === undefined
        || method.definition.getExceptions().some(e => e.toUpperCase() === name.toUpperCase()));
  }

  /** true if the class or one of its superclasses is declared, or if a superclass is not known */
  private mayThrow(name: string | undefined, method: IMethod, file: ABAPFile): boolean {
    if (method.allowed === false) {
      return false;
    } else if (method.definition === undefined) {
      return true;
    }

    const declared = method.definition.getRaising().map(r => r.toUpperCase());
    const {names, complete} = this.withSuperClasses(name ?? "", file);
    if (names.some(n => declared.includes(n))) {
      return true;
    }
    // the superclasses of the predefined classes are known, also if the classes are not in the registry
    return complete === false && PREDEFINED.includes(names[names.length - 1]) === false;
  }

  /** calls that let an exception out, and RAISE EXCEPTION of exceptions that are not declared in methods that may raise */
  private checkCalls(file: ABAPFile, obj: ABAPObject, methods: IMethod[]): Issue[] {
    const issues: Issue[] = [];
    for (const found of [...this.uncaught.runParsed(file, obj), ...this.unhandledClassic.runParsed(file, obj)]) {
      const method = methods.find(m => found.getStart().isBetween(m.start, m.end));
      if (method === undefined) {
        continue;
      }
      const raise = method.statements.some(s => s.get() instanceof Statements.Raise
        && positionKey(s.getStart()) === positionKey(found.getStart()));
      if (raise === false || method.allowed === true) {
        issues.push(this.issue(file, found.getStart(), found.getEnd(), found.getMessage()));
      }
    }
    return issues;
  }

}
