import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPObject} from "../objects/_abap_object";
import {Class, Interface, Program} from "../objects";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {InfoClassImplementation, InfoClassDefinition, InfoInterfaceDefinition, InfoMethodDefinition} from "../abap/4_file_information/_abap_file_information";
import {IRuleMetadata, RuleTag} from "./_irule";
import * as Structures from "../abap/3_structures/structures";
import {Identifier} from "../abap/4_file_information/_identifier";
import {Visibility} from "../abap/4_file_information/visibility";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper, IEdit} from "../edit_helper";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ReferenceType} from "../abap/5_syntax/_reference";

export class ImplementMethodsConf extends BasicRuleConfig {
}

interface IMethod {
  objectName: string;
  method: InfoMethodDefinition;
}

interface IClassInfo {
  def: InfoClassDefinition;
  /** undefined if there is no implementation part, eg. if all methods of the class are abstract */
  impl: InfoClassImplementation | undefined;
}

export class ImplementMethods extends ABAPRule {
  private conf = new ImplementMethodsConf();
  private obj: ABAPObject;

  public getMetadata(): IRuleMetadata {
    return {
      key: "implement_methods",
      title: "Implement methods",
      shortDescription: `Checks for abstract methods, also from superclasses, and methods from interfaces which need implementing.`,
      extendedInformation: `INCLUDE programs are only checked in connection with their main programs.`,
      tags: [RuleTag.Syntax, RuleTag.Quickfix],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ImplementMethodsConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject) {
    let ret: Issue[] = [];

    if (file.getStructure() === undefined) {
      return [];
    } else if (obj instanceof Program && obj.isInclude() === true) {
      return [];
    }

    this.obj = obj;

    for (const classDefinition of file.getInfo().listClassDefinitions()) {
      const classImplementation = this.lookupImplementationInObject(classDefinition.name, obj);

      ret = ret.concat(this.checkClass(classDefinition, classImplementation));
      ret = ret.concat(this.checkInterfaces(classDefinition, classImplementation));
      ret = ret.concat(this.checkInherited(classDefinition, classImplementation));
    }

    return ret;
  }

/////////////////////////////////

  private lookupImplementationInObject(name: string, obj: ABAPObject) {
    for (const sub of obj.getABAPFiles()) {
      const impl = sub.getInfo().getClassImplementationByName(name);
      if (impl !== undefined) {
        return impl;
      }
    }
    return undefined;
  }

  private lookupDefinitionInObject(name: string) {
    for (const sub of this.obj.getABAPFiles()) {
      const def = sub.getInfo().getClassDefinitionByName(name);
      if (def !== undefined) {
        return def;
      }
    }
    return undefined;
  }

  private checkClass(def: InfoClassDefinition, impl: InfoClassImplementation | undefined): Issue[] {
    const ret: Issue[] = [];

    for (const md of def.methods) {
      // "METHODS zif~m REDEFINITION" can be implemented as "METHOD alias", and the other way around
      const found = this.findImplementation(md.name, def, impl);

      if (md.isAbstract === true) {
        if (found !== undefined) {
          const issue = Issue.atIdentifier(found, "Do not implement abstract method \"" + md.name + "\"", this.getMetadata().key, this.conf.severity);
          ret.push(issue);
        }
        if (def.isAbstract) {
          continue;
        } else {
          const message = "Abstract methods can only be defined in abstract classes, " + md.name;
          const issue = Issue.atIdentifier(md.identifier, message, this.getMetadata().key, this.conf.severity);
          ret.push(issue);
          break;
        }
      }

      if (impl === undefined) {
        const message = "Class implementation for \"" + def.name + "\" not found";
        const issue = Issue.atIdentifier(def.identifier, message, this.getMetadata().key, this.conf.severity);
        ret.push(issue);
      } else if (found === undefined && this.isOptional(md.name, def) === false) {
        const message = "Implement method \"" + md.name + "\"";
        const fix = this.buildFix(impl, md.name);
        const issue = Issue.atIdentifier(impl.identifier, message, this.getMetadata().key, this.conf.severity, fix);
        ret.push(issue);
      }
    }

    return ret;
  }

  private buildFix(impl: InfoClassImplementation, methodName: string): IEdit | undefined {
    const file = this.obj.getABAPFileByName(impl.identifier.getFilename());
    if (file === undefined) {
      return undefined;
    }

    for (const i of file.getStructure()?.findAllStatements(Statements.ClassImplementation) || []) {
      const name = i.findFirstExpression(Expressions.ClassName)?.getFirstToken().getStr().toUpperCase();
      if (name === impl.identifier.getName().toUpperCase()) {
        return EditHelper.insertAt(file, i.getLastToken().getEnd(), `
  METHOD ${methodName.toLowerCase()}.
    RETURN. " todo, implement method
  ENDMETHOD.`);
      }
    }

    return undefined;
  }

  /** adds both the redefinition and the implementation, undefined if one of them cannot be added */
  private buildRedefinitionFix(def: InfoClassDefinition, impl: InfoClassImplementation,
                               methodName: string, visibility: Visibility): IEdit | undefined {
    const implementation = this.buildFix(impl, methodName);
    const file = this.obj.getABAPFileByName(def.identifier.getFilename());
    if (implementation === undefined || file === undefined) {
      return undefined;
    }

    for (const c of file.getStructure()?.findAllStructures(Structures.ClassDefinition) || []) {
      const name = c.findFirstStatement(Statements.ClassDefinition)?.findFirstExpression(Expressions.ClassName)?.getFirstToken().getStr();
      if (name?.toUpperCase() !== def.name.toUpperCase()) {
        continue;
      }
      // abstract methods cannot be private
      const section = visibility === Visibility.Protected
        ? c.findFirstStatement(Statements.Protected)
        : c.findFirstStatement(Statements.Public);
      if (section === undefined) {
        return undefined;
      }
      const redefinition = EditHelper.insertAt(file, section.getLastToken().getEnd(), `
    METHODS ${methodName.toLowerCase()} REDEFINITION.`);
      return EditHelper.merge(implementation, redefinition);
    }

    return undefined;
  }

  private findInterface(identifier: Identifier, name: string): InfoInterfaceDefinition | Issue | undefined {
    const idef = this.findInterfaceByName(name, identifier);

    if (idef === undefined) {
      const message = "Implemented interface \"" + name + "\" not found";
      const issue = Issue.atIdentifier(identifier, message, this.getMetadata().key, this.conf.severity);
      return issue;
    }

    return idef;
  }

  private findInterfaceByName(name: string, usedAt: Identifier): InfoInterfaceDefinition | undefined {
    const intf = this.reg.getObject("INTF", name) as Interface | undefined;
    const global = intf?.getMainABAPFile()?.getInfo().listInterfaceDefinitions()[0];

    let local: InfoInterfaceDefinition | undefined = undefined;
    for (const file of this.obj.getABAPFiles()) {
      local = file.getInfo().getInterfaceDefinitionByName(name);
      if (local) {
        break;
      }
    }

    if (local === undefined || global === undefined) {
      return global || local;
    }

    // both a local and a global interface exist with the same name, use what the syntax check resolved
    const resolved = this.findResolvedInterface(name, usedAt);
    if (resolved !== undefined) {
      for (const file of this.obj.getABAPFiles()) {
        for (const idef of file.getInfo().listInterfaceDefinitions()) {
          if (idef.identifier.equals(resolved)) {
            return idef;
          }
        }
      }
    }

    return global;
  }

  private findResolvedInterface(name: string, usedAt: Identifier): Identifier | undefined {
    const scope = new SyntaxLogic(this.reg, this.obj).run().spaghetti.lookupPosition(usedAt.getStart(), usedAt.getFilename());
    const upper = name.toUpperCase();
    for (const ref of scope?.getData().references || []) {
      if (ref.referenceType === ReferenceType.ObjectOrientedReference
          && ref.extra?.ooType === "INTF"
          && ref.extra?.ooName?.toUpperCase() === upper) {
        return ref.resolved;
      }
    }
    return undefined;
  }

  /** including implemented super interfaces */
  private findInterfaceMethods(idef: InfoInterfaceDefinition): IMethod[] {
    const methods = idef.methods.map((m) => {
      return {objectName: idef.name, method: m};
    });
    for (const i of idef.interfaces) {
      const sup = this.findInterface(idef.identifier, i.name);
      if (sup !== undefined && !(sup instanceof Issue)) {
        sup.methods.forEach(m => {
          methods.push({objectName: sup.name, method: m});
        });
      }
    }
    return methods;
  }

  private findSuperClass(def: InfoClassDefinition): IClassInfo | undefined {
    const name = def.superClassName;
    if (name === undefined) {
      return undefined;
    }
    // the super class of a global class is global, even if the current object has a local class with the same name
    return def.isGlobal
      ? this.findGlobalClass(name) || this.findLocalClass(name)
      : this.findLocalClass(name) || this.findGlobalClass(name);
  }

  private findLocalClass(name: string): IClassInfo | undefined {
    const def = this.lookupDefinitionInObject(name);
    return def ? {def, impl: this.lookupImplementationInObject(name, this.obj)} : undefined;
  }

  private findGlobalClass(name: string): IClassInfo | undefined {
    const global = this.reg.getObject("CLAS", name) as Class | undefined;
    const def = global?.getClassDefinition();
    return global && def ? {def, impl: this.lookupImplementationInObject(name, global)} : undefined;
  }

  /** the class itself followed by its super classes, stops at unknown super classes and cyclic inheritance */
  private listClassChain(def: InfoClassDefinition, impl: InfoClassImplementation | undefined): IClassInfo[] {
    const ret: IClassInfo[] = [];
    const visited = new Set<string>();
    let current: IClassInfo | undefined = {def, impl};
    while (current !== undefined && visited.has(current.def.name.toUpperCase()) === false) {
      visited.add(current.def.name.toUpperCase());
      ret.push(current);
      current = this.findSuperClass(current.def);
    }
    return ret;
  }

  /** abstract methods from the super classes, which are not implemented */
  private checkInherited(def: InfoClassDefinition, impl: InfoClassImplementation | undefined): Issue[] {
    if (def.isAbstract === true || def.superClassName === undefined) {
      return [];
    }

    const ret: Issue[] = [];
    const reported = new Set<string>();
    const chain = this.listClassChain(def, impl);

    for (let i = 1; i < chain.length; i++) {
      const declaring = chain[i].def;
      for (const m of this.listAbstractMethods(declaring, chain.slice(i + 1))) {
        const key = this.resolveAliases(m.name, declaring);
        if (reported.has(key)
            || this.isOptional(m.name, declaring)
            || this.isHandledByClass(key, def)
            || chain.slice(0, i).some(c => this.isImplementedInClass(key, c))) {
          continue;
        }
        reported.add(key);

        const message = "Implement abstract method \"" + m.name + "\" from class \"" + declaring.name + "\"";
        const fix = impl ? this.buildRedefinitionFix(def, impl, m.name, m.visibility) : undefined;
        ret.push(Issue.atIdentifier((impl || def).identifier, message, this.getMetadata().key, this.conf.severity, fix));
      }
    }

    return ret;
  }

  /** methods which are declared abstract in the class, own methods as well as methods from interfaces */
  private listAbstractMethods(def: InfoClassDefinition, superClasses: IClassInfo[]): {name: string, visibility: Visibility}[] {
    const ret = def.methods.filter(m => m.isAbstract).map(m => {
      return {name: m.name, visibility: m.visibility};
    });

    const interfaceNames = new Set<string>();
    for (const i of def.interfaces) {
      this.listInterfaces(i.name, def.identifier, interfaceNames);
    }
    for (const interfaceName of interfaceNames) {
      // the additions do not count if a super class already includes the interface
      if (superClasses.some(s => this.includesInterface(s.def, interfaceName))) {
        continue;
      }
      const idef = this.findInterfaceByName(interfaceName, def.identifier);
      for (const m of idef?.methods || []) {
        const name = idef!.name + "~" + m.name;
        if (this.isAbstractInClass(name.toUpperCase(), interfaceName, def)) {
          ret.push({name, visibility: Visibility.Public});
        }
      }
    }

    return ret;
  }

  private includesInterface(def: InfoClassDefinition, interfaceName: string): boolean {
    return def.interfaces.some(i => this.listInterfaces(i.name, def.identifier).has(interfaceName));
  }

  /** a missing implementation is already reported by checkClass() or checkInterfaces() */
  private isHandledByClass(name: string, def: InfoClassDefinition): boolean {
    if (def.methods.some(m => this.resolveAliases(m.name, def) === name)) {
      return true;
    }
    const [interfaceName, methodName] = name.split("~");
    return methodName !== undefined && def.interfaces.some(i => i.partial === false && i.allAbstract === false
      && this.listInterfaces(i.name, def.identifier).has(interfaceName));
  }

  /** a redefinition counts, if its implementation is missing the issue belongs to the class with the redefinition */
  private isImplementedInClass(name: string, c: IClassInfo): boolean {
    return c.def.methods.some(m => m.isAbstract === false && this.resolveAliases(m.name, c.def) === name)
      || this.findImplementation(name, c.def, c.impl) !== undefined;
  }

  private checkInterfaces(def: InfoClassDefinition, impl: InfoClassImplementation | undefined): Issue[] {
    const ret: Issue[] = [];
    // an interface can be reached via several implemented interfaces, check each method once
    const checked = new Set<string>();

    for (const interfaceInfo of def.interfaces) {
      const idef = this.findInterface(def.identifier, interfaceInfo.name);

      if (idef === undefined || interfaceInfo.partial === true || interfaceInfo.allAbstract === true) {
        continue; // ignore parser errors in interface
      } else if (idef instanceof Issue) {
        return [idef];
      }

      for (const m of this.findInterfaceMethods(idef)) {
        const key = (m.objectName + "~" + m.method.name).toUpperCase();
        if (checked.has(key)) {
          continue;
        }
        checked.add(key);

        if (m.method.isDefaultIgnore === true || m.method.isDefaultFail === true) {
          // the interface says an implementation is optional, so asking for one
          // reports an error where ABAP reports none
          continue;
        }

        if (def.isAbstract && this.isAbstract(m, def)) {
          continue;
        }

        if (this.isImplemented(m, def, impl) === false) {
          const message = "Implement method \"" + m.method.name + "\" from interface \"" + m.objectName + "\"";
          if (impl) {
            const fix = this.buildFix(impl, m.objectName + "~" + m.method.name);
            const issue = Issue.atIdentifier(impl.identifier, message, this.getMetadata().key, this.conf.severity, fix);
            ret.push(issue);
          } else {
            const issue = Issue.atIdentifier(def.identifier, message, this.getMetadata().key, this.conf.severity);
            ret.push(issue);
          }
        }
      }
    }

    return ret;
  }

  /** the method is abstract via INTERFACES in the class or in one of its super classes */
  private isAbstract(m: IMethod, def: InfoClassDefinition): boolean {
    const name = (m.objectName + "~" + m.method.name).toUpperCase();
    return this.listClassChain(def, undefined).some(c => this.isAbstractInClass(name, m.objectName.toUpperCase(), c.def));
  }

  private isAbstractInClass(name: string, objectName: string, def: InfoClassDefinition): boolean {
    const previous = new Set<string>();
    for (const i of def.interfaces) {
      const interfaceName = i.name.toUpperCase();
      const included = this.listInterfaces(interfaceName, def.identifier);
      // the additions do not count if a previous INTERFACES statement already includes the interface
      if (previous.has(interfaceName) === false) {
        const names = i.abstractMethods.filter(a => a.includes("~") === false).map(a => interfaceName + "~" + a);
        if (previous.has(objectName) === false) {
          if (i.allAbstract === true && included.has(objectName)) {
            return true;
          }
          // "zif~m" belongs to an included interface, the other names are methods or aliases of the interface itself
          names.push(...i.abstractMethods.filter(a => a.includes("~")));
        }
        if (names.some(n => this.resolveAliases(n, def) === name)) {
          return true;
        }
      }
      included.forEach(n => previous.add(n));
    }
    return false;
  }

  /** upper case names of the interface and all the interfaces it includes */
  private listInterfaces(name: string, usedAt: Identifier, found = new Set<string>()): Set<string> {
    const upper = name.toUpperCase();
    if (found.has(upper) === false) {
      found.add(upper);
      for (const i of this.findInterfaceByName(upper, usedAt)?.interfaces || []) {
        this.listInterfaces(i.name, usedAt, found);
      }
    }
    return found;
  }

  private isImplemented(m: IMethod, def: InfoClassDefinition, impl: InfoClassImplementation | undefined): boolean {
    const name = m.objectName + "~" + m.method.name;
    return this.listClassChain(def, impl).some(c => this.findImplementation(name, c.def, c.impl) !== undefined);
  }

  /** a redefined interface method with DEFAULT IGNORE or DEFAULT FAIL, the redefinition falls back to the default behavior */
  private isOptional(name: string, def: InfoClassDefinition): boolean {
    const [interfaceName, methodName] = this.resolveAliases(name, def).split("~");
    if (methodName === undefined) {
      return false;
    }
    const method = this.findInterfaceByName(interfaceName, def.identifier)?.methods
      .find(m => m.name.toUpperCase() === methodName);
    return method?.isDefaultIgnore === true || method?.isDefaultFail === true;
  }

  /** the implementation of the method, it can use the name of the method or of any alias for it */
  private findImplementation(name: string, def: InfoClassDefinition, impl: InfoClassImplementation | undefined): Identifier | undefined {
    const direct = impl?.methods.find(m => m.getName().toUpperCase() === name.toUpperCase());
    if (direct !== undefined || impl === undefined) {
      return direct;
    }
    const resolved = this.resolveAliases(name, def);
    return impl.methods.find(m => this.resolveAliases(m.getName(), def) === resolved);
  }

  /** upper case name of the component the name stands for, "ZIF~M" for an alias declared in the class, in one of its
   * super classes or in an interface, where an alias can stand for another alias. Other names are returned as they are */
  private resolveAliases(name: string, def: InfoClassDefinition): string {
    let current = name.toUpperCase();
    if (current.includes("~") === false) {
      const component = this.findAliasComponent(def, current);
      if (component === undefined) {
        return current;
      }
      current = component.toUpperCase();
    }

    const visited = new Set<string>();
    while (visited.has(current) === false) {
      visited.add(current);
      const [interfaceName, component] = current.split("~");
      const alias = this.findInterfaceByName(interfaceName, def.identifier)?.aliases
        .find(a => a.name.toUpperCase() === component);
      if (alias === undefined) {
        break;
      }
      current = alias.component.toUpperCase();
    }
    return current;
  }

  /** the component behind FOR, of the alias in the class or in one of its super classes */
  private findAliasComponent(def: InfoClassDefinition, aliasName: string): string | undefined {
    for (const c of this.listClassChain(def, undefined)) {
      const alias = c.def.aliases.find(a => a.name.toUpperCase() === aliasName);
      if (alias !== undefined) {
        return alias.component;
      }
    }
    return undefined;
  }

}
