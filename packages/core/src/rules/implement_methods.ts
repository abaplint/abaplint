import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPObject} from "../objects/_abap_object";
import {Class, Interface, Program} from "../objects";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {InfoClassImplementation, InfoClassDefinition, InfoInterfaceDefinition, InfoMethodDefinition} from "../abap/4_file_information/_abap_file_information";
import {IRuleMetadata, RuleTag} from "./_irule";
import {Identifier} from "../abap/4_file_information/_identifier";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper, IEdit} from "../edit_helper";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ReferenceType} from "../abap/5_syntax/_reference";

// todo: abstract methods from superclass parents(might be multiple), if class is not abstract

export class ImplementMethodsConf extends BasicRuleConfig {
}

interface IMethod {
  objectName: string;
  method: InfoMethodDefinition;
}

export class ImplementMethods extends ABAPRule {
  private conf = new ImplementMethodsConf();
  private obj: ABAPObject;

  public getMetadata(): IRuleMetadata {
    return {
      key: "implement_methods",
      title: "Implement methods",
      shortDescription: `Checks for abstract methods and methods from interfaces which need implementing.`,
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

  private findClass(name: string): {def: InfoClassDefinition, impl: InfoClassImplementation} | undefined {
    let def = this.lookupDefinitionInObject(name);
    let impl = this.lookupImplementationInObject(name, this.obj);
    if (def && impl) {
      return {def, impl};
    }

    const global = this.reg.getObject("CLAS", name) as Class | undefined;
    if (global) {
      def = global.getClassDefinition();
      impl = this.lookupImplementationInObject(name, global);
      if (def && impl) {
        return {def, impl};
      }
    }

    return undefined;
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
    const visited = new Set<string>();
    let current: InfoClassDefinition | undefined = def;
    while (current !== undefined && !visited.has(current.name.toUpperCase())) {
      visited.add(current.name.toUpperCase());
      if (this.isAbstractInClass(name, m.objectName.toUpperCase(), current)) {
        return true;
      }
      current = current.superClassName ? this.findClass(current.superClassName)?.def : undefined;
    }
    return false;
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
    if (impl === undefined) {
      return false;
    }

    const name = m.objectName + "~" + m.method.name;
    if (this.findImplementation(name, def, impl) !== undefined) {
      return true;
    }

    if (def.superClassName !== undefined) {
      const clas = this.findClass(def.superClassName);
      if (clas) {
        return this.isImplemented(m, clas?.def, clas?.impl);
      }
    }

    return false;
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
    const visited = new Set<string>();
    let current: InfoClassDefinition | undefined = def;
    while (current !== undefined && !visited.has(current.name.toUpperCase())) {
      visited.add(current.name.toUpperCase());
      const alias = current.aliases.find(a => a.name.toUpperCase() === aliasName);
      if (alias !== undefined) {
        return alias.component;
      }
      current = current.superClassName ? this.findClass(current.superClassName)?.def : undefined;
    }
    return undefined;
  }

}