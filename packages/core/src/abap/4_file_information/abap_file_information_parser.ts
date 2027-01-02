import * as Structures from "../3_structures/structures";
import * as Expressions from "../2_statements/expressions";
import * as Statements from "../2_statements/statements";
import {StructureNode, StatementNode, ExpressionNode} from "../nodes";
import {Identifier, removeEscape} from "./_identifier";
import * as Tokens from "../1_lexer/tokens";
import {Visibility} from "./visibility";
import {IStatementRunnable} from "../2_statements/statement_runnable";
import {ParsedFileInformation} from "./parsed_file_information";
import {InfoClassImplementation, InfoClassDefinition, InfoMethodDefinition, InfoInterfaceDefinition, InfoAttribute, InfoAlias, AttributeLevel, InfoMethodParameter, MethodParameterDirection, InfoFormDefinition, InfoImplementing, InfoConstant, Duration, RiskLevel} from "./_abap_file_information";

export class ABAPFileInformationParser {
  private readonly filename: string;

  public constructor(filename: string) {
    this.filename = filename;
  }

  public parse(structure: StructureNode | undefined): ParsedFileInformation {
    const result: ParsedFileInformation = {
      interfaces: [],
      classes: [],
      forms: [],
      implementations: [],
    };

    if (structure === undefined) {
      return result;
    }

    result.classes = this.parseClasses(structure);
    result.interfaces = this.parseInterfaces(structure);
    result.implementations = this.parseClassImplementations(structure);
    result.forms = this.parseForms(structure);

    return result;
  }

  private parseClassImplementations(structure: StructureNode): InfoClassImplementation[] {
    const implementations: InfoClassImplementation[] = [];

    for (const found of structure.findAllStructures(Structures.ClassImplementation)) {
      const methods = [];
      for (const method of found.findAllStructures(Structures.Method)) {
        const methodName = method.findFirstExpression(Expressions.MethodName)?.getFirstToken();
        if (methodName) {
          methods.push(new Identifier(methodName, this.filename));
        }
      }

      const name = found.findFirstStatement(Statements.ClassImplementation)!.findFirstExpression(Expressions.ClassName)!.getFirstToken();
      implementations.push({
        name: removeEscape(name.getStr()),
        identifier: new Identifier(name, this.filename),
        methods,
      });
    }

    return implementations;
  }

  private parseForms(structure: StructureNode): InfoFormDefinition[] {
    const forms: InfoFormDefinition[] = [];

    for (const statement of structure.findAllStructures(Structures.Form)) {
      // FORMs can contain a dash in the name
      const pos = statement.findFirstExpression(Expressions.FormName)!.getFirstToken().getStart();
      const name = statement.findFirstExpression(Expressions.FormName)!.concatTokens();
      const nameToken = new Tokens.Identifier(pos, name);
      forms.push({
        name: removeEscape(nameToken.getStr()),
        identifier: new Identifier(nameToken, this.filename),
      });
    }

    return forms;
  }

  private parseInterfaces(structure: StructureNode): InfoInterfaceDefinition[] {
    const interfaces: InfoInterfaceDefinition[] = [];

    for (const found of structure.findDirectStructures(Structures.Interface)) {
      const i = found.findFirstStatement(Statements.Interface);
      if (i === undefined) {
        throw new Error("Interface expected, parseInterfaces");
      }
      const interfaceName = i.findDirectExpression(Expressions.InterfaceName)!.getFirstToken();
      const methods = this.parseMethodDefinition(found, Visibility.Public);
      const attributes = this.parseAttributes(found, Visibility.Public);
      const aliases = this.parseAliases(found, Visibility.Public);
      const constants = this.parseConstants(found, Visibility.Public);
      const g = i.findDirectExpression(Expressions.ClassGlobal);

      interfaces.push({
        name: interfaceName.getStr(),
        identifier: new Identifier(interfaceName, this.filename),
        isLocal: g === undefined,
        isGlobal: g !== undefined,
        interfaces: this.getImplementing(found),
        aliases,
        methods,
        constants,
        attributes,
      });
    }

    return interfaces;
  }

  private parseClasses(structure: StructureNode): InfoClassDefinition[] {
    const classes: InfoClassDefinition[] = [];

    for (const found of structure.findAllStructures(Structures.ClassDefinition)) {
      const className = found.findFirstStatement(Statements.ClassDefinition)!.findFirstExpression(Expressions.ClassName)!.getFirstToken();

      const methods = this.parseMethodDefinition(found.findFirstStructure(Structures.PublicSection), Visibility.Public);
      methods.push(...this.parseMethodDefinition(found.findFirstStructure(Structures.ProtectedSection), Visibility.Protected));
      methods.push(...this.parseMethodDefinition(found.findFirstStructure(Structures.PrivateSection), Visibility.Private));

      const attributes = this.parseAttributes(found.findFirstStructure(Structures.PublicSection), Visibility.Public);
      attributes.push(...this.parseAttributes(found.findFirstStructure(Structures.ProtectedSection), Visibility.Protected));
      attributes.push(...this.parseAttributes(found.findFirstStructure(Structures.PrivateSection), Visibility.Private));

      const aliases = this.parseAliases(found.findFirstStructure(Structures.PublicSection), Visibility.Public);
      aliases.push(...this.parseAliases(found.findFirstStructure(Structures.ProtectedSection), Visibility.Protected));
      aliases.push(...this.parseAliases(found.findFirstStructure(Structures.PrivateSection), Visibility.Private));

      const constants = this.parseConstants(found.findFirstStructure(Structures.PublicSection), Visibility.Public);
      constants.push(...this.parseConstants(found.findFirstStructure(Structures.ProtectedSection), Visibility.Protected));
      constants.push(...this.parseConstants(found.findFirstStructure(Structures.PrivateSection), Visibility.Private));

      const superClass = found.findFirstExpression(Expressions.SuperClassName)?.getFirstToken().getStr();
      const superClassName = superClass && removeEscape(superClass);
      const containsGlobal = found.findFirstExpression(Expressions.ClassGlobal);
      const cdef = found.findFirstStatement(Statements.ClassDefinition);
      const concat = cdef?.concatTokens().toUpperCase() || "";

      let riskLevel: RiskLevel | undefined;
      if (concat.includes("RISK LEVEL CRITICAL")) {
        riskLevel = RiskLevel.critical;
      } else if (concat.includes("RISK LEVEL DANGEROUS")) {
        riskLevel = RiskLevel.dangerous;
      } else if (concat.includes("RISK LEVEL HARMLESS")) {
        riskLevel = RiskLevel.harmless;
      }

      let duration: Duration | undefined;
      if (concat.includes("DURATION SHORT")) {
        duration = Duration.short;
      } else if (concat.includes("DURATION LONG")) {
        duration = Duration.long;
      } else if (concat.includes("DURATION MEDIUM")) {
        duration = Duration.medium;
      }

      classes.push({
        name: removeEscape(className.getStr()),
        identifier: new Identifier(className, this.filename),
        isLocal: containsGlobal === undefined,
        isGlobal: containsGlobal !== undefined,
        methods,
        superClassName,
        interfaces: this.getImplementing(found),
        isForTesting: concat.includes(" FOR TESTING"),
        duration,
        riskLevel,
        isAbstract: cdef?.findDirectTokenByText("ABSTRACT") !== undefined,
        isSharedMemory: concat.includes(" SHARED MEMORY ENABLED"),
        behaviorDefinitionName: this.findBehaviorDefinitionName(cdef),
        isFinal: found.findFirstExpression(Expressions.ClassFinal) !== undefined,
        aliases,
        attributes,
        constants,
      });
    }

    return classes;
  }

  ///////////////////

  /** "FOR BEHAVIOR OF" and "FOR EVENTS OF" both use the BehaviorDefinitionName expression,
   * so look at the token two positions before the expression to tell them apart */
  private findBehaviorDefinitionName(cdef: StatementNode | undefined): string | undefined {
    const children = cdef?.getChildren() || [];
    for (let i = 2; i < children.length; i++) {
      const child = children[i];
      if (child instanceof ExpressionNode
          && child.get() instanceof Expressions.BehaviorDefinitionName
          && children[i - 2].concatTokens().toUpperCase() === "BEHAVIOR") {
        return child.concatTokens();
      }
    }
    return undefined;
  }

  private getImplementing(input: StructureNode): InfoImplementing[] {
    const ret: InfoImplementing[] = [];
    for (const node of input.findAllStatements(Statements.InterfaceDef)) {
      const abstract = node.findDirectExpression(Expressions.AbstractMethods);
      const abstractMethods: string[] = [];
      if (abstract) {
        for (const m of abstract.findDirectExpressions(Expressions.MethodName)) {
          abstractMethods.push(m.concatTokens().toUpperCase());
        }
      }

      const final = node.findDirectExpression(Expressions.FinalMethods);
      const finalMethods: string[] = [];
      if (final) {
        for (const m of final.findDirectExpressions(Expressions.MethodName)) {
          finalMethods.push(m.concatTokens().toUpperCase());
        }
      }

      const concat = node.concatTokens().toUpperCase();
      const allAbstract = concat.includes(" ALL METHODS ABSTRACT");
      const partial = concat.includes(" PARTIALLY IMPLEMENTED");
      const name = node.findFirstExpression(Expressions.InterfaceName)!.getFirstToken().getStr().toUpperCase();
      ret.push({
        name,
        partial,
        allAbstract,
        abstractMethods,
        finalMethods,
      });
    }
    return ret;
  }

  private parseAliases(node: StructureNode | undefined, visibility: Visibility): InfoAlias[] {
    if (node === undefined) {
      return [];
    }

    const ret: InfoAlias[] = [];
    for (const a of node.findAllStatements(Statements.Aliases)) {
      const name = a.findFirstExpression(Expressions.SimpleName)!.getFirstToken();
      const comp = a.findFirstExpression(Expressions.Field)!.getFirstToken();

      ret.push({
        name: removeEscape(name.getStr()),
        identifier: new Identifier(name, this.filename),
        visibility,
        component: removeEscape(comp.getStr()),
      });
    }

    return ret;
  }

  private parseConstants(node: StructureNode | undefined, visibility: Visibility): InfoConstant[] {
    if (node === undefined) {
      return [];
    }

    const results: InfoConstant[] = [];
    for (const constant of node.findAllStatements(Statements.Constant)) {
      const name = constant.findFirstExpression(Expressions.DefinitionName)!.getFirstToken();
      const typeName = constant.findFirstExpression(Expressions.TypeName);

      // VALUE `const_value` -> `const_value`
      const literal = constant.findFirstExpression(Expressions.Value)?.getTokens()[1].getStr() ?? "``";
      // `const_value` -> const_value
      const value = literal.slice(1, literal?.length - 1);

      results.push({
        name: removeEscape(name.getStr()),
        typeName: typeName ? removeEscape(typeName.getFirstToken().getStr()) : "",
        value: value,
        identifier: new Identifier(name, this.filename),
        visibility,
      });
    }

    return results;
  }

  private parseAttributes(node: StructureNode | undefined, visibility: Visibility): InfoAttribute[] {
    if (node === undefined) {
      return [];
    }

    const contents = node.findFirstStructure(Structures.SectionContents);
    if (contents === undefined) {
      return [];
    }

    const ret: InfoAttribute[] = [];
    const data = contents.findDirectStatements(Statements.Data);
    for (const structure of contents.findDirectStructures(Structures.Data)) {
      const begin = structure.findDirectStatement(Statements.DataBegin)!;
      if (begin.findDirectExpression(Expressions.DefinitionName)) {
        data.push(begin);
      }
    }
    for (const d of data) {
      const name = d.findFirstExpression(Expressions.DefinitionName)?.getFirstToken();
      if (name === undefined) {
        continue;
      }
      ret.push({
        name: removeEscape(name.getStr()),
        identifier: new Identifier(name, this.filename),
        level: AttributeLevel.Instance,
        readOnly: this.isReadOnly(d),
        visibility,
      });
    }
    const classData = contents.findDirectStatements(Statements.ClassData);
    for (const structure of contents.findDirectStructures(Structures.ClassData)) {
      classData.push(structure.findDirectStatement(Statements.ClassDataBegin)!);
    }
    for (const d of classData) {
      const name = (d.findFirstExpression(Expressions.DefinitionName)
        ?? d.findDirectExpression(Expressions.NamespaceSimpleName))!.getFirstToken();
      ret.push({
        name: removeEscape(name.getStr()),
        identifier: new Identifier(name, this.filename),
        level: AttributeLevel.Static,
        readOnly: this.isReadOnly(d),
        visibility,
      });
    }
    for (const d of contents.findDirectStatements(Statements.Constant)) {
      const name = d.findFirstExpression(Expressions.DefinitionName)!.getFirstToken();
      ret.push({
        name: removeEscape(name.getStr()),
        identifier: new Identifier(name, this.filename),
        level: AttributeLevel.Constant,
        readOnly: true,
        visibility,
      });
    }

    return ret;
  }

  private isReadOnly(statement: StatementNode): boolean {
    const definition = statement.findDirectExpression(Expressions.DataDefinition);
    const nodes = definition
      ? [definition, ...definition.findDirectExpressions(Expressions.TypeTable),
        ...definition.findDirectExpressions(Expressions.TypeStructure)]
      : [statement];
    // In these grammar nodes, a direct ONLY token only occurs in the READ-ONLY modifier, READ also in TABLE FOR READ RESULT.
    return nodes.some(node => node.findDirectTokenByText("ONLY") !== undefined);
  }

  private parseMethodDefinition(node: StructureNode | undefined, visibility: Visibility): InfoMethodDefinition[] {
    if (node === undefined) {
      return [];
    }

    const methods: InfoMethodDefinition[] = [];
    for (const def of node.findAllStatements(Statements.MethodDef)) {
      const methodName = def.findDirectExpression(Expressions.MethodName)?.getFirstToken();
      if (methodName === undefined) {
        continue;
      }

      const parameters = this.parseMethodParameters(def);
      const concatenated = def.concatTokens().toUpperCase();

      methods.push({
        name: removeEscape(methodName.getStr()),
        identifier: new Identifier(methodName, this.filename),
        isRedefinition: def.findDirectExpression(Expressions.Redefinition) !== undefined,
        isForTesting: concatenated.includes(" FOR TESTING"),
        isFinal: concatenated.includes(" FINAL"),
        isDefaultIgnore: concatenated.includes(" DEFAULT IGNORE"),
        isDefaultFail: concatenated.includes(" DEFAULT FAIL"),
        isAbstract: def.findDirectExpression(Expressions.Abstract) !== undefined,
        isEventHandler: def.findDirectExpression(Expressions.EventHandler) !== undefined,
        visibility,
        parameters,
        raising: this.names(def.findDirectExpression(Expressions.MethodDefRaising), Expressions.ClassName),
        exceptions: this.names(def.findDirectExpression(Expressions.MethodDefExceptions), Expressions.NamespaceSimpleName),
      });
    }
    return methods;
  }

  private names(node: ExpressionNode | undefined, type: new () => IStatementRunnable): string[] {
    return (node?.findAllExpressions(type) || []).map(n => removeEscape(n.concatTokens()));
  }

  // todo, refactor this method, it is too long
  private parseMethodParameters(node: StatementNode): InfoMethodParameter[] {
    const ret: InfoMethodParameter[] = [];

    const importing = node.findFirstExpression(Expressions.MethodDefImporting);
    if (importing) {
      for (const param of importing.findAllExpressions(Expressions.MethodParam)) {
        const name = param.findDirectExpression(Expressions.MethodParamName)?.getFirstToken();
        if (name) {
          ret.push({
            name: name.getStr().replace("!", ""),
            identifier: new Identifier(name, this.filename),
            direction: MethodParameterDirection.Importing,
          });
        }
      }
    }

    const exporting = node.findFirstExpression(Expressions.MethodDefExporting);
    if (exporting) {
      for (const param of exporting.findAllExpressions(Expressions.MethodParam)) {
        const name = param.findDirectExpression(Expressions.MethodParamName)?.getFirstToken();
        if (name) {
          ret.push({
            name: name.getStr().replace("!", ""),
            identifier: new Identifier(name, this.filename),
            direction: MethodParameterDirection.Exporting,
          });
        }
      }
    }

    const changing = node.findFirstExpression(Expressions.MethodDefChanging);
    if (changing) {
      for (const param of changing.findAllExpressions(Expressions.MethodParam)) {
        const name = param.findDirectExpression(Expressions.MethodParamName)?.getFirstToken();
        if (name) {
          ret.push({
            name: name.getStr().replace("!", ""),
            identifier: new Identifier(name, this.filename),
            direction: MethodParameterDirection.Changing,
          });
        }
      }
    }

    const returning = node.findFirstExpression(Expressions.MethodDefReturning);
    if (returning) {
      const name = returning.findDirectExpression(Expressions.MethodParamName)?.getFirstToken();
      if (name) {
        ret.push({
          name: name.getStr().replace("!", ""),
          identifier: new Identifier(name, this.filename),
          direction: MethodParameterDirection.Returning,
        });
      }
    }

    return ret;
  }

}
