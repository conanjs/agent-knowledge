// controller: a minimal operator for lab.example.com/v1 Widgets in one namespace.
// For each Widget it keeps a ConfigMap "widget-<name>" (owned by the Widget, so deleting the
// Widget garbage-collects it) and writes status through the status subresource.
// The informer resyncs every 10 s, so a deleted ConfigMap is recreated (level-triggered).
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	corev1 "k8s.io/api/core/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/client-go/dynamic"
	"k8s.io/client-go/dynamic/dynamicinformer"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/rest"
	"k8s.io/client-go/tools/cache"
)

var gvr = schema.GroupVersionResource{Group: "lab.example.com", Version: "v1", Resource: "widgets"}

type ctrl struct {
	dyn dynamic.Interface
	kc  kubernetes.Interface
	ns  string
}

func (c *ctrl) reconcile(u *unstructured.Unstructured) {
	ctx := context.Background()
	if u.GetDeletionTimestamp() != nil {
		return
	}
	size, _, _ := unstructured.NestedInt64(u.Object, "spec", "size")
	color, _, _ := unstructured.NestedString(u.Object, "spec", "color")
	name := "widget-" + u.GetName()
	want := map[string]string{"size": fmt.Sprint(size), "color": color}
	t := true
	owner := metav1.OwnerReference{APIVersion: "lab.example.com/v1", Kind: "Widget", Name: u.GetName(), UID: u.GetUID(), Controller: &t, BlockOwnerDeletion: &t}
	cm, err := c.kc.CoreV1().ConfigMaps(c.ns).Get(ctx, name, metav1.GetOptions{})
	switch {
	case apierrors.IsNotFound(err):
		cm = &corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{Name: name, Namespace: c.ns, OwnerReferences: []metav1.OwnerReference{owner}}, Data: want}
		if _, err := c.kc.CoreV1().ConfigMaps(c.ns).Create(ctx, cm, metav1.CreateOptions{}); err != nil {
			log.Printf("controller: widget %s: create configmap %s: %v", u.GetName(), name, err)
			return
		}
		log.Printf("controller: widget %s: created configmap %s %v", u.GetName(), name, want)
	case err != nil:
		log.Printf("controller: widget %s: get configmap: %v", u.GetName(), err)
		return
	case cm.Data["size"] != want["size"] || cm.Data["color"] != want["color"]:
		cm.Data = want
		if _, err := c.kc.CoreV1().ConfigMaps(c.ns).Update(ctx, cm, metav1.UpdateOptions{}); err != nil {
			log.Printf("controller: widget %s: update configmap %s: %v", u.GetName(), name, err)
			return
		}
		log.Printf("controller: widget %s: updated configmap %s %v", u.GetName(), name, want)
	}
	gen := u.GetGeneration()
	og, _, _ := unstructured.NestedInt64(u.Object, "status", "observedGeneration")
	phase, _, _ := unstructured.NestedString(u.Object, "status", "phase")
	if og == gen && phase == "Ready" {
		return
	}
	u = u.DeepCopy()
	unstructured.SetNestedField(u.Object, map[string]interface{}{"phase": "Ready", "configMap": name, "observedGeneration": gen}, "status")
	if _, err := c.dyn.Resource(gvr).Namespace(c.ns).UpdateStatus(ctx, u, metav1.UpdateOptions{}); err != nil {
		log.Printf("controller: widget %s: update status: %v", u.GetName(), err)
		return
	}
	log.Printf("controller: widget %s: status phase=Ready observedGeneration=%d", u.GetName(), gen)
}

func main() {
	cfg, err := rest.InClusterConfig()
	if err != nil {
		log.Fatal(err)
	}
	c := &ctrl{dyn: dynamic.NewForConfigOrDie(cfg), kc: kubernetes.NewForConfigOrDie(cfg), ns: os.Getenv("WATCH_NAMESPACE")}
	f := dynamicinformer.NewFilteredDynamicSharedInformerFactory(c.dyn, 10*time.Second, c.ns, nil)
	inf := f.ForResource(gvr).Informer()
	inf.AddEventHandler(cache.ResourceEventHandlerFuncs{
		AddFunc:    func(o interface{}) { c.reconcile(o.(*unstructured.Unstructured)) },
		UpdateFunc: func(_, o interface{}) { c.reconcile(o.(*unstructured.Unstructured)) },
		DeleteFunc: func(o interface{}) {
			if u, ok := o.(*unstructured.Unstructured); ok {
				log.Printf("controller: widget %s deleted; its configmap is left to the garbage collector", u.GetName())
			}
		},
	})
	log.Printf("controller: watching widgets in namespace %s (resync 10s)", c.ns)
	stop := make(chan struct{})
	f.Start(stop)
	<-stop
}
