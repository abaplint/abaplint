import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import * as Structures from "../abap/3_structures/structures";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {ExpressionNode, StatementNode, StructureNode} from "../abap/nodes";
import {Severity} from "../severity";
import {hasCall, normalizedTokens} from "./_compare";
import {Unknown} from "../abap/2_statements/statements/_statement";
import {BuiltIn} from "../abap/5_syntax/_builtin";
import {CharacterType} from "../abap/types/basic";
import {Comment, Pragma} from "../abap/1_lexer/tokens";
import {EditHelper, IEdit} from "../edit_helper";
import {ObjectAnalysis, expressionType, mergeEdits} from "./_procedure_analysis";
import {InfoClassDefinition} from "../abap/4_file_information/_abap_file_information";

export class UnitTestAssertionsConf extends BasicRuleConfig {
  public severity?: Severity = Severity.Warning;
  /** Report assertions that cannot fail: assert_equals or assert_equals_float with the same operand for act and exp,
   * assert_true with abap_true or 'X', assert_false with abap_false, space or ' ' */
  public cannotFail: boolean = true;
  /** Report the ASSERT statement in FOR TESTING classes */
  public assertStatement: boolean = true;
  /** Report methods declared FOR TESTING that assert nothing, neither directly nor via a helper method */
  public missingAssertion: boolean = false;
  /** Report a CATCH with assertions when the test also passes if the exception is not raised, eg. cl_abap_unit_assert=>fail( )
   * is missing at the end of the TRY block */
  public missingFail: boolean = false;
  /** Report assert_equals with abap_true or abap_false for exp, use assert_true or assert_false */
  public booleanEquals: boolean = false;
}

const ASSERT_CLASSES = ["CL_ABAP_UNIT_ASSERT", "CL_AUNIT_ASSERT"];

/** the parameters that assert_equals has in common with assert_true and assert_false, and exp */
const BOOLEAN_PARAMETERS = new Set(["ACT", "EXP", "MSG", "LEVEL", "QUIT"]);

/** a class, or a method in the path of a call to another class, that asserts according to its name */
const ASSERTING_NAME = /ASSERT|VERIFY/;

/** a literal or a boolean constant */
const CONSTANT = /^('.*'|`.*`|(- )?\d+|ABAP_TRUE|ABAP_FALSE|SPACE)$/;

/** the statements behind these in the method are not reached */
const LEAVES = [Statements.Return, Statements.Exit, Statements.Continue, Statements.Check, Statements.Raise,
  Statements.Retry, Statements.Resume];

interface IClass {
  /** the object the class is found in, its local classes are visible to the class */
  obj: ABAPObject;
  definition: InfoClassDefinition;
  /** the method implementations by upper case name */
  methods: Map<string, StructureNode>;
}

/** what is known when following the calls of one test method */
interface ITrace {
  /** the class of the test method, me-> calls start here */
  self: IClass;
  /** also RAISE, ASSERT, names and unknown methods count as asserting. False in classes that are not FOR TESTING,
   * where these belong to the code under test, there only cl_abap_unit_assert and cl_aunit_assert count */
  testCode: boolean;
  visited: Set<StructureNode>;
}

export class UnitTestAssertions extends ABAPRule {
  private conf = new UnitTestAssertionsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "unit_test_assertions",
      title: "Unit test assertions",
      shortDescription: `Reports unit test assertions that cannot fail, ASSERT statements in test classes, and tests without assertions`,
      extendedInformation: `Only code in FOR TESTING classes is checked. Each check has its own option.

cannotFail: an assertion of cl_abap_unit_assert or cl_aunit_assert that passes whatever the code under test does.
assert_equals and assert_equals_float with the same operand for act and exp, assert_true with abap_true or 'X',
assert_false with abap_false, space or ' '. Not reported: operands that contain a method call or NEW, as two calls
can return different values; two different literals or constants; assertions that always fail.

assertStatement: the ASSERT statement. A failing ASSERT ends in the runtime error ASSERTION_FAILED, so the test
run shows a short dump instead of a failed test with act, exp and a message. Use cl_abap_unit_assert instead.
Not reported: ASSERT in classes that are not FOR TESTING.

missingAssertion, off by default: a method declared FOR TESTING that asserts nothing, also when it is empty. Such a
test passes as long as the code under test does not dump. These count as asserting: cl_abap_unit_assert and
cl_aunit_assert, RAISE EXCEPTION, THROW, ASSERT, and calls of methods that assert. Methods of the test class, its
superclasses, and static methods of other classes are followed; a method of the test class or its superclasses that
cannot be resolved counts as asserting. A call to another class also counts when the called class, object or method has
"assert" or "verify" in its name, e.g. cl_abap_testdouble=>verify_expectations. Names with "check" or "fail" do not
count, they are common in the code under test. Instance methods of other classes, and methods of classes in
dependencies, are not followed.
Known case: a test that only expects that no exception is raised is reported, add an explicit assertion, or exclude
the file in the configuration of the rule.

missingFail, off by default: a CATCH block with an assertion, where nothing notices that the exception is not raised. The
assertion is then skipped and the test passes. Call cl_abap_unit_assert=>fail( ) at the end of the TRY block.
Not reported: a TRY block that asserts something, directly or via a method; a CATCH block that always fails, as the
exception is not expected; a CATCH block with a RETURN or similar; when the statements after ENDTRY use the variable of
CATCH ... INTO, or assert something and the CATCH block has other statements than assertions, eg. sets a flag.

booleanEquals, off by default: assert_equals of cl_abap_unit_assert with abap_true or abap_false for exp, where act is
of type c with length 1, like abap_bool. assert_true and assert_false say the same with one parameter less.
Not reported: act of another type or of a type that is not known, a constant for act, calls with other parameters than
act, exp, msg, level and quit, and objects with syntax errors.`,
      tags: [],
      badExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA mt_rows TYPE string_table.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA(lv_count) = lines( mt_rows ).
    cl_abap_unit_assert=>assert_equals( act = lv_count exp = lv_count ).
    cl_abap_unit_assert=>assert_true( abap_true ).
    ASSERT lv_count = 2.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA mt_rows TYPE string_table.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA(lv_count) = lines( mt_rows ).
    cl_abap_unit_assert=>assert_equals( act = lv_count exp = 2 ).
    cl_abap_unit_assert=>assert_true( xsdbool( lv_count > 0 ) ).
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: UnitTestAssertionsConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    const issues: Issue[] = [];
    const structure = file.getStructure();
    if (structure === undefined) {
      return [];
    }

    const testClasses = this.testClassNames(obj);
    if (testClasses.size === 0) {
      return [];
    }

    for (const implementation of structure.findAllStructures(Structures.ClassImplementation)) {
      const name = implementation.findFirstStatement(Statements.ClassImplementation)
        ?.findFirstExpression(Expressions.ClassName)?.concatTokens().toUpperCase();
      if (name === undefined || testClasses.has(name) === false) {
        continue;
      }

      for (const statement of implementation.findAllStatementNodes()) {
        if (this.conf.assertStatement === true && statement.get() instanceof Statements.Assert) {
          const message = "Use cl_abap_unit_assert instead of ASSERT in a test class";
          issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
        } else if (this.conf.cannotFail === true && statement.get() instanceof Statements.Call) {
          const message = this.cannotFail(statement);
          if (message !== undefined) {
            issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
          }
        }
      }

      if (this.conf.booleanEquals === true) {
        issues.push(...this.booleanEquals(file, obj, implementation));
      }

      if (this.conf.missingAssertion === true) {
        issues.push(...this.missingAssertion(file, obj, name));
      }
      if (this.conf.missingFail === true) {
        issues.push(...this.missingFail(file, obj, name, implementation));
      }
    }

    return issues;
  }

  private booleanEquals(file: ABAPFile, obj: ABAPObject, implementation: StructureNode): Issue[] {
    const issues: Issue[] = [];
    for (const statement of implementation.findAllStatementNodes()) {
      if (!(statement.get() instanceof Statements.Call) || this.assertMethod(statement) !== "ASSERT_EQUALS") {
        continue;
      }
      const call = this.assertCall(statement);
      const act = call?.parameters.get("ACT");
      const exp = call?.parameters.get("EXP");
      if (call === undefined || act === undefined || exp === undefined
          || call.className !== "CL_ABAP_UNIT_ASSERT"
          || CONSTANT.test(normalizedTokens(act))
          || [...call.parameters.keys()].some(k => BOOLEAN_PARAMETERS.has(k) === false)) {
        continue;
      }
      const expected = normalizedTokens(exp);
      if (expected !== "ABAP_TRUE" && expected !== "ABAP_FALSE") {
        continue;
      }

      const procedure = ObjectAnalysis.run(this.reg, obj)?.procedures.find(p => p.file === file && p.statements.includes(statement));
      const type = procedure === undefined ? undefined : expressionType(procedure, act);
      if (!(type instanceof CharacterType) || type.getLength() !== 1) {
        continue;
      }
      const method = expected === "ABAP_TRUE" ? "assert_true" : "assert_false";
      const message = `Use ${method} instead of assert_equals with ${expected.toLowerCase()}`;
      const fix = this.booleanFix(file, statement, method);
      issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity, fix));
    }
    return issues;
  }

  /** renames the method and removes the parameter exp, undefined if a comment is next to it */
  private booleanFix(file: ABAPFile, statement: StatementNode, method: string): IEdit | undefined {
    const token = statement.getTokens().find(t => t.getStr().toUpperCase() === "ASSERT_EQUALS");
    const list = statement.findFirstExpression(Expressions.ParameterListS)?.findDirectExpressions(Expressions.ParameterS) || [];
    const index = list.findIndex(p => p.getFirstToken().getStr().toUpperCase() === "EXP");
    if (token === undefined || index < 0 || list.length < 2) {
      return undefined;
    }

    const start = index === 0 ? list[0].getFirstToken().getStart() : list[index - 1].getLastToken().getEnd();
    const end = index === 0 ? list[1].getFirstToken().getStart() : list[index].getLastToken().getEnd();
    if (file.getTokens().some(t => (t instanceof Comment || t instanceof Pragma) && t.getStart().isBetween(start, end))) {
      return undefined;
    }
    return mergeEdits(file, [EditHelper.replaceToken(file, token, method), EditHelper.deleteRange(file, start, end)]);
  }

  private missingAssertion(file: ABAPFile, obj: ABAPObject, className: string): Issue[] {
    const issues: Issue[] = [];
    const self = this.findClass(className, obj);
    for (const method of self?.definition.methods || []) {
      const implementation = self?.methods.get(method.name.toUpperCase());
      if (self === undefined || method.isForTesting === false || implementation === undefined) {
        continue;
      }
      if (this.asserts(implementation, self, {self, testCode: true, visited: new Set()}) === false) {
        const message = `Test method ${method.name} asserts nothing`;
        issues.push(Issue.atStatement(file, implementation.getFirstStatement()!, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  private missingFail(file: ABAPFile, obj: ABAPObject, className: string, implementation: StructureNode): Issue[] {
    const self = this.findClass(className, obj);
    if (self === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    for (const method of implementation.findAllStructures(Structures.Method)) {
      const all = method.findAllStatementNodes();
      for (const node of method.findAllStructuresRecursive(Structures.Try)) {
        const body = node.findDirectStructure(Structures.Body)?.findAllStatementNodes() || [];
        const end = all.indexOf(node.getLastChild() as StatementNode);
        const after = all.slice(end + 1);
        const asserts = (statements: readonly StatementNode[]) =>
          this.statementsAssert(statements, self, {self, testCode: true, visited: new Set()});
        if (asserts(body)) {
          continue;
        }

        for (const block of node.findDirectStructures(Structures.Catch)) {
          const [statement, ...handler] = block.findAllStatementNodes();
          const variable = statement.findFirstExpression(Expressions.TargetField)?.concatTokens();
          const assertions = handler.filter(s => this.assertMethod(s) !== undefined);
          if (assertions.length === 0
              || handler.some(s => LEAVES.some(l => s.get() instanceof l))
              || assertions.some(s => this.alwaysFails(s, variable))
              || (variable !== undefined && this.reads(after, variable))
              || (handler.length > assertions.length && asserts(after))) {
            continue;
          }
          const message = "The test passes if the exception is not raised, call cl_abap_unit_assert=>fail( ) at the end of the TRY block";
          issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
        }
      }
    }
    return issues;
  }

  /** the first statement with the variable is not a CLEAR or the next CATCH ... INTO */
  private reads(statements: readonly StatementNode[], variable: string): boolean {
    const first = statements.find(s => s.getTokens().some(t => t.getStr().toUpperCase() === variable.toUpperCase()));
    return first !== undefined && !(first.get() instanceof Statements.Catch) && !(first.get() instanceof Statements.Clear);
  }

  /** the name of the called method of cl_abap_unit_assert or cl_aunit_assert, upper case */
  private assertMethod(statement: StatementNode): string | undefined {
    return /^(?:CALL METHOD )?(?:CL_ABAP_UNIT_ASSERT|CL_AUNIT_ASSERT)=>(\w+)/.exec(statement.concatTokens().toUpperCase())?.[1];
  }

  /** fail( ), or an assertion that says that the exception is not expected, eg. assert_not_bound( lx_error ) */
  private alwaysFails(statement: StatementNode, variable: string | undefined): boolean {
    const method = this.assertMethod(statement);
    if (method?.startsWith("ASSERT_") !== true) {
      return true;
    }
    const parameters = this.assertCall(statement)?.parameters;
    const act = parameters?.get("ACT");
    const exp = parameters?.get("EXP");
    const value = act ? normalizedTokens(act) : undefined;
    switch (method) {
      case "ASSERT_NOT_BOUND":
      case "ASSERT_INITIAL":
        return value !== undefined && value === variable?.toUpperCase();
      case "ASSERT_TRUE":
        return value === "ABAP_FALSE" || value === "SPACE" || value === "''" || value === "' '";
      case "ASSERT_FALSE":
        return value === "ABAP_TRUE" || value === "'X'";
      case "ASSERT_EQUALS":
        return act !== undefined && exp !== undefined && CONSTANT.test(value!) && CONSTANT.test(normalizedTokens(exp))
          && value !== normalizedTokens(exp);
      default:
        return false;
    }
  }

  /** the method implementation, which is in the class, asserts something, directly or via the methods it calls */
  private asserts(implementation: StructureNode, clas: IClass, trace: ITrace): boolean {
    if (trace.visited.has(implementation)) {
      return false;
    }
    trace.visited.add(implementation);
    return this.statementsAssert(implementation.findAllStatementNodes(), clas, trace);
  }

  private statementsAssert(statements: readonly StatementNode[], clas: IClass, trace: ITrace): boolean {
    for (const statement of statements) {
      const type = statement.get();
      if (trace.testCode === true
          && (type instanceof Statements.Raise
          || type instanceof Statements.Assert
          || type instanceof Unknown
          || statement.findFirstExpression(Expressions.Throw) !== undefined)) {
        return true;
      }
      for (const call of statement.findAllExpressionsMulti([Expressions.MethodCallChain, Expressions.MethodSource], true)) {
        if (this.callAsserts(call, clas, trace)) {
          return true;
        }
      }
    }
    return false;
  }

  /** call is a MethodCallChain or a MethodSource */
  private callAsserts(call: ExpressionNode, clas: IClass, trace: ITrace): boolean {
    const path = this.callPath(call);
    // a method of the class itself, or a static method, anything behind it is called on the result
    const match = /^(?:(ME|SUPER)->|([\w/]+)=>)?([\w~/]+|\(\))(?:\(\)(.*))?$/.exec(path);
    const [, reference, className, method, rest] = match || [];
    const isOwn = match !== null && (className === undefined || className === trace.self.definition.name.toUpperCase());

    if (trace.testCode === true && ASSERTING_NAME.test((isOwn ? rest : path) || "")) {
      return true;
    } else if (match === null) {
      return false;
    } else if (isOwn === false) {
      if (ASSERT_CLASSES.includes(className)) {
        return true;
      }
      const other = this.findClass(className, clas.obj);
      const found = this.findImplementation(method, other);
      if (other === undefined || found === undefined) {
        return false;
      }
      const testCode = trace.testCode && other.definition.isForTesting;
      const visited = testCode === trace.testCode ? trace.visited : new Set<StructureNode>();
      return this.asserts(found.implementation, found.clas, {self: other, testCode, visited});
    }

    const start = reference === "SUPER" ? this.findSuperClass(clas) : trace.self;
    const found = this.findImplementation(method, start);
    if (found !== undefined) {
      return this.asserts(found.implementation, found.clas, trace);
    } else if (reference === undefined && BuiltIn.methods[method] !== undefined) {
      return false;
    }
    // unknown, eg. the superclass is not part of the registry, this is not proof of a missing assertion
    return trace.testCode;
  }

  /** the called names in upper case without parameters, eg. ME->GET_HELPER()->CHECK(), a dynamic name is "()" */
  private callPath(call: ExpressionNode): string {
    return call.getChildren().map(child => {
      const type = child.get();
      if (type instanceof Expressions.MethodCall) {
        return child.getFirstToken().getStr() + "()";
      } else if (type instanceof Expressions.Dynamic) {
        return "()";
      } else if (child instanceof ExpressionNode && (type instanceof Expressions.NewObject || type instanceof Expressions.Cast)) {
        return "NEW " + child.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens();
      }
      return child.concatTokens();
    }).join("").toUpperCase();
  }

  /** the implementation of the method in the class or the nearest superclass, undefined if unknown */
  private findImplementation(method: string, start: IClass | undefined): {implementation: StructureNode, clas: IClass} | undefined {
    const seen = new Set<InfoClassDefinition>();
    let clas = start;
    while (clas !== undefined && seen.has(clas.definition) === false) {
      seen.add(clas.definition);
      const implementation = clas.methods.get(method);
      if (implementation !== undefined) {
        // the method bodies of dependencies are skipped by default, and can be stubs without code
        const isStub = this.reg.isDependency(clas.obj) && implementation.findAllStatementNodes().length === 2;
        return isStub ? undefined : {implementation, clas};
      }
      clas = this.findSuperClass(clas);
    }
    return undefined;
  }

  private findSuperClass(clas: IClass): IClass | undefined {
    const name = clas.definition.superClassName;
    return name === undefined ? undefined : this.findClass(name, clas.obj);
  }

  /** the local class of the object, or else the global class */
  private findClass(name: string, obj: ABAPObject): IClass | undefined {
    const global = this.reg.getObject("CLAS", name);
    for (const o of global instanceof ABAPObject && global !== obj ? [obj, global] : [obj]) {
      const definition = o.getABAPFiles().map(f => f.getInfo().getClassDefinitionByName(name)).find(d => d !== undefined);
      if (definition !== undefined) {
        return {obj: o, definition, methods: this.findMethods(name, o)};
      }
    }
    return undefined;
  }

  private findMethods(className: string, obj: ABAPObject): Map<string, StructureNode> {
    const ret = new Map<string, StructureNode>();
    for (const file of obj.getABAPFiles()) {
      for (const implementation of file.getStructure()?.findAllStructures(Structures.ClassImplementation) || []) {
        if (implementation.findFirstExpression(Expressions.ClassName)?.concatTokens().toUpperCase() !== className.toUpperCase()) {
          continue;
        }
        for (const method of implementation.findAllStructures(Structures.Method)) {
          const name = method.findFirstExpression(Expressions.MethodName)?.concatTokens().toUpperCase();
          if (name !== undefined) {
            ret.set(name, method);
          }
        }
      }
    }
    return ret;
  }

  /** names of the FOR TESTING classes defined in any file of the object, upper case */
  private testClassNames(obj: ABAPObject): Set<string> {
    const ret = new Set<string>();
    for (const f of obj.getABAPFiles()) {
      for (const def of f.getInfo().listClassDefinitions()) {
        if (def.isForTesting === true) {
          ret.add(def.name.toUpperCase());
        }
      }
    }
    return ret;
  }

  /** returns the message if the call is an assertion that cannot fail */
  private cannotFail(statement: StatementNode): string | undefined {
    const call = this.assertCall(statement);
    if (call === undefined) {
      return undefined;
    }

    if (call.method === "ASSERT_EQUALS" || call.method === "ASSERT_EQUALS_FLOAT") {
      const act = call.parameters.get("ACT");
      const exp = call.parameters.get("EXP");
      if (act === undefined || exp === undefined || hasCall(act) || hasCall(exp)) {
        return undefined;
      }
      if (normalizedTokens(act) === normalizedTokens(exp)) {
        return "Assertion cannot fail, act and exp are the same";
      }
    } else if (call.method === "ASSERT_TRUE" || call.method === "ASSERT_FALSE") {
      const act = call.parameters.get("ACT");
      if (act === undefined) {
        return undefined;
      }
      const value = normalizedTokens(act);
      if (call.method === "ASSERT_TRUE" && (value === "ABAP_TRUE" || value === "'X'")) {
        return "Assertion cannot fail, act is abap_true";
      } else if (call.method === "ASSERT_FALSE"
          && (value === "ABAP_FALSE" || value === "SPACE" || value === "''" || value === "' '")) {
        return "Assertion cannot fail, act is abap_false";
      }
    }

    return undefined;
  }

  /** class method call of cl_abap_unit_assert or cl_aunit_assert: method name and the sources by parameter name, upper case */
  private assertCall(statement: StatementNode): {className: string, method: string, parameters: Map<string, ExpressionNode>} | undefined {
    let className: ExpressionNode | undefined;
    let methodName: ExpressionNode | undefined;
    let parameters: ExpressionNode | undefined;

    const chain = statement.findDirectExpression(Expressions.MethodCallChain);
    const source = statement.findDirectExpression(Expressions.MethodSource);
    if (chain !== undefined) {
      const children = chain.getChildren();
      const methodCall = chain.findDirectExpression(Expressions.MethodCall);
      if (children.length !== 3 || methodCall === undefined) {
        return undefined;
      }
      className = chain.findDirectExpression(Expressions.ClassName);
      methodName = methodCall.findDirectExpression(Expressions.MethodName);
      parameters = methodCall.findDirectExpression(Expressions.MethodCallParam);
    } else if (source !== undefined) {
      const children = source.getChildren();
      if (children.length !== 3) {
        return undefined;
      }
      className = source.findDirectExpression(Expressions.ClassName);
      methodName = source.findDirectExpression(Expressions.AttributeName);
      parameters = statement.findDirectExpression(Expressions.MethodCallBody);
    }

    if (className === undefined
        || methodName === undefined
        || parameters === undefined
        || ASSERT_CLASSES.includes(className.concatTokens().toUpperCase()) === false) {
      return undefined;
    }

    // CALL METHOD x( ... ) and the functional call have a MethodCallParam, CALL METHOD x EXPORTING ... has not
    const param = parameters.get() instanceof Expressions.MethodCallParam
      ? parameters : parameters.findDirectExpression(Expressions.MethodCallParam);
    const list = param?.findDirectExpression(Expressions.ParameterListS)
      || (param || parameters).findDirectExpression(Expressions.MethodParameters)?.findDirectExpression(Expressions.ParameterListS);

    const map = new Map<string, ExpressionNode>();
    const single = param?.findDirectExpression(Expressions.Source);
    if (single !== undefined) {
      // only the preferred parameter is given, for the assertions checked here it is ACT
      map.set("ACT", single);
    }
    for (const parameter of list?.findDirectExpressions(Expressions.ParameterS) || []) {
      const name = parameter.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
      const value = parameter.findDirectExpression(Expressions.Source);
      if (name !== undefined && value !== undefined) {
        map.set(name, value);
      }
    }

    return {className: className.concatTokens().toUpperCase(), method: methodName.concatTokens().toUpperCase(), parameters: map};
  }
}
