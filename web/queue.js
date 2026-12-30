import {showImage} from './preview.js';

function control(icon,label,action) {
    const button=document.createElement('button');
    button.className='quiet icon';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.innerHTML='<svg aria-hidden="true"><use href="#i-'+icon+'"/></svg>';
    button.onclick=action;
    return button;
}

export function addImageRow(item,queue,onRemove) {
    const el=document.createElement('div');
    el.className='image-row';
    el.innerHTML='<button class="image-open"><img alt=""><span></span></button><div class="order"></div>';
    const open=el.querySelector('.image-open');
    open.onclick=()=>showImage(queue,queue.indexOf(item)+1);
    open.title=item.file.name;
    const image=open.querySelector('img');
    image.src=item.thumbnail;
    image.draggable=false;
    const text=open.querySelector('span');
    text.textContent=item.file.name;
    const size=document.createElement('small');
    size.textContent=item.width+' × '+item.height;
    text.append(size);
    const remove=control('x','移除 '+item.file.name,()=>onRemove(item));
    remove.classList.add('remove');
    el.append(remove);
    document.getElementById('images').append(el);
    item.el=el;
}

export function arrange(queue,sortable,changed) {
    let dragging;
    function move(from,to,focus) {
        const previous=queue.indexOf(from);
        if(previous===to || previous<0 || to<0 || to>=queue.length)return;
        queue.splice(previous,1);
        queue.splice(to,0,from);
        const container=from.el.parentElement;
        container.insertBefore(from.el,queue[to+1]?.el || null);
        arrange(queue,true,changed);
        if(focus) {
            const controls=from.el.querySelectorAll('.order button');
            const button=controls[focus==='up'?0:1];
            (button.disabled?from.el.querySelector('.order button:enabled'):button)?.focus();
        }
        changed();
    }
    for(const [index,item] of queue.entries()) {
        const el=item.el;
        const controls=el.querySelector('.order');
        controls.replaceChildren();
        el.classList.add('orderable');
        el.draggable=sortable && queue.length>1;
        el.ondragstart=el.ondragover=el.ondragleave=el.ondrop=el.ondragend=null;
        if(!el.draggable) continue;
        const up=control('arrow-up','上移 '+item.file.name,()=>move(item,index-1,'up'));
        const down=control('arrow-down','下移 '+item.file.name,()=>move(item,index+1,'down'));
        up.disabled=index===0;
        down.disabled=index===queue.length-1;
        controls.append(up,down);
        el.ondragstart=event=>{
            if(event.target.closest('input, .file-body'))return event.preventDefault();
            dragging=item;
            event.dataTransfer.effectAllowed='move';
            event.dataTransfer.setData('text/plain',String(index));
            el.classList.add('moving');
        };
        el.ondragover=event=>{
            if(!dragging || dragging===item)return;
            event.preventDefault();
            el.classList.add('target');
        };
        el.ondragleave=()=>el.classList.remove('target');
        el.ondragend=()=>{
            for(const row of queue)row.el.classList.remove('moving','target');
            dragging=null;
        };
        el.ondrop=event=>{
            if(!dragging)return;
            event.stopPropagation();
            event.preventDefault();
            const from=dragging;
            from.el.ondragend();
            move(from,index);
        };
    }
}
