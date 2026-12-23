document.addEventListener('DOMContentLoaded', function() {
    // Atualizar o ano atual no rodapé
    document.getElementById('current-year').textContent = new Date().getFullYear();

    // Alternar tema claro/escuro
    const themeToggle = document.querySelector('.theme-toggle');
    
    themeToggle.addEventListener('click', function() {
        document.body.classList.toggle('dark');
        
        // Alternar ícone do tema
        const icon = themeToggle.querySelector('i');
        if (document.body.classList.contains('dark')) {
            icon.classList.remove('fa-moon');
            icon.classList.add('fa-sun');
            localStorage.setItem('theme', 'dark');
        } else {
            icon.classList.remove('fa-sun');
            icon.classList.add('fa-moon');
            localStorage.setItem('theme', 'light');
        }
    });

    // Verificar tema salvo
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark');
        const icon = themeToggle.querySelector('i');
        icon.classList.remove('fa-moon');
        icon.classList.add('fa-sun');
    }

    // Botão voltar ao topo
    const backToTopButton = document.getElementById('back-to-top');
    
    window.addEventListener('scroll', function() {
        if (window.scrollY > 300) {
            backToTopButton.classList.add('visible');
        } else {
            backToTopButton.classList.remove('visible');
        }
    });
    
    backToTopButton.addEventListener('click', function() {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });

    // Rolagem suave para links de navegação
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            
            const targetId = this.getAttribute('href');
            const targetElement = document.querySelector(targetId);
            
            if (targetElement) {
                const header = document.querySelector('.header');
                // No celular, parte da barra fica fora da tela (top negativo)
                const headerHeight = header.offsetHeight + Math.min(0, parseFloat(getComputedStyle(header).top) || 0);
                const targetPosition = targetElement.getBoundingClientRect().top + window.pageYOffset - headerHeight;
                
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });

    // Barra: se solta da página ao rolar e marca a seção atual
    const siteHeader = document.querySelector('.header');
    const navMarker = document.querySelector('.nav-marker');
    const navLinks = [...document.querySelectorAll('.nav a')];
    const navSections = navLinks.map(link => document.querySelector(link.getAttribute('href')));
    let headerFrame = 0;

    function updateHeader() {
        headerFrame = 0;
        siteHeader.classList.toggle('scrolled', window.scrollY > 10);

        const line = window.innerHeight * 0.4;
        const atBottom = window.scrollY > 10 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
        const current = atBottom
            ? navSections.length - 1
            : navSections.findLastIndex(section => section.getBoundingClientRect().top <= line);

        navLinks.forEach((link, index) => {
            if (index === current) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });

        navMarker.classList.toggle('visible', current >= 0);
        if (current >= 0) {
            navMarker.style.setProperty('--marker-x', navLinks[current].offsetLeft + 'px');
            navMarker.style.setProperty('--marker-width', navLinks[current].offsetWidth + 'px');
        }
    }

    function requestHeaderUpdate() {
        if (!headerFrame) headerFrame = requestAnimationFrame(updateHeader);
    }

    window.addEventListener('scroll', requestHeaderUpdate, { passive: true });
    window.addEventListener('resize', requestHeaderUpdate);
    document.fonts.ready.then(updateHeader);
    updateHeader();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Ícones da abertura: de tempos em tempos, um deles muda para um quadradinho vazio
    const tilesGrid = document.querySelector('.tiles');
    const movingTiles = [...tilesGrid.querySelectorAll('.tile:not(.t-emoji)')];
    const smallScreen = window.matchMedia('(max-width: 860px)');
    let tilesVisible = false;
    let lastTile = null;

    function freeCells() {
        const taken = new Set();
        tilesGrid.querySelectorAll('.tile').forEach(tile => {
            const style = getComputedStyle(tile);
            const row = parseInt(style.gridRowStart);
            const column = parseInt(style.gridColumnStart);
            const size = tile.classList.contains('t-emoji') ? 2 : 1;
            for (let r = row; r < row + size; r++) {
                for (let c = column; c < column + size; c++) taken.add(r + '/' + c);
            }
        });

        // Na tela grande, as bordas da grade ficam livres para respirar
        const [firstRow, lastRow, firstColumn, lastColumn] = smallScreen.matches ? [1, 5, 1, 6] : [2, 6, 2, 7];
        const free = [];
        for (let r = firstRow; r <= lastRow; r++) {
            for (let c = firstColumn; c <= lastColumn; c++) {
                if (!taken.has(r + '/' + c)) free.push([r, c]);
            }
        }
        return free;
    }

    const pickRandom = list => list[Math.floor(Math.random() * list.length)];

    function moveOneTile() {
        if (!tilesVisible || document.hidden || reducedMotion.matches) return;

        const tile = pickRandom(movingTiles.filter(item => item !== lastTile));
        lastTile = tile;
        tile.classList.add('is-away');

        setTimeout(() => {
            const [row, column] = pickRandom(freeCells());
            tile.style.gridArea = row + ' / ' + column;
            tile.classList.remove('is-away');
        }, 650);
    }

    new IntersectionObserver(entries => {
        tilesVisible = entries[entries.length - 1].isIntersecting;
    }).observe(tilesGrid);

    // A grade muda de tamanho no celular: volta às posições do CSS
    smallScreen.addEventListener('change', () => {
        movingTiles.forEach(tile => tile.style.gridArea = '');
    });

    setInterval(moveOneTile, 2200);

    // Seta "clique para ampliar": desenha quando aparece na tela
    const note = document.querySelector('.note');
    note.classList.add('will-draw');
    new IntersectionObserver((entries, observer) => {
        if (entries.some(entry => entry.isIntersecting)) {
            note.classList.add('is-drawn');
            observer.disconnect();
        }
    }, { threshold: 0.8 }).observe(note);

    // Ampliar as imagens dos projetos
    const lightbox = document.getElementById('lightbox');
    const lightboxImage = lightbox.querySelector('.lightbox-image');

    document.querySelectorAll('.project-image').forEach(button => {
        button.addEventListener('click', function() {
            const image = button.querySelector('img');
            lightboxImage.src = image.src;
            lightboxImage.alt = image.alt;
            lightboxImage.classList.remove('zoomed');
            lightbox.showModal();
        });
    });

    // Clicar na imagem alterna entre caber na tela e tamanho real; clicar fora fecha
    lightbox.addEventListener('click', function(e) {
        if (e.target === lightboxImage) {
            lightboxImage.classList.toggle('zoomed');
        } else {
            lightbox.close();
        }
    });

    // Validação do formulário de contato
    const contactForm = document.getElementById('contact-form');
    const formStatus = document.getElementById('form-status');

    function showFormStatus(type, message) {
        formStatus.className = 'form-status ' + type;
        formStatus.textContent = message;
    }

    if (contactForm) {
        // Usa as mensagens de erro da página em vez dos avisos do navegador
        contactForm.noValidate = true;

        contactForm.addEventListener('submit', async function (e) {
            e.preventDefault();
            showFormStatus('', '');

            // Reset error messages
            document.querySelectorAll('.error-message').forEach(el => {
                el.style.display = 'none';
                el.textContent = '';
            });
    
            let isValid = true;
    
            // Validate name
            const nome = document.getElementById('nome');
            if (!nome.value.trim()) {
                document.getElementById('nome-error').textContent = 'Nome é obrigatório';
                document.getElementById('nome-error').style.display = 'block';
                isValid = false;
            }
    
            // Validate email
            const email = document.getElementById('email');
            if (!email.value.trim()) {
                document.getElementById('email-error').textContent = 'Email é obrigatório';
                document.getElementById('email-error').style.display = 'block';
                isValid = false;
            } else if (!isValidEmail(email.value)) {
                document.getElementById('email-error').textContent = 'Email inválido';
                document.getElementById('email-error').style.display = 'block';
                isValid = false;
            }
    
            // Validate subject
            const assunto = document.getElementById('assunto');
            if (!assunto.value.trim()) {
                document.getElementById('assunto-error').textContent = 'Assunto é obrigatório';
                document.getElementById('assunto-error').style.display = 'block';
                isValid = false;
            }
    
            // Validate message
            const mensagem = document.getElementById('mensagem');
            if (!mensagem.value.trim()) {
                document.getElementById('mensagem-error').textContent = 'Mensagem é obrigatória';
                document.getElementById('mensagem-error').style.display = 'block';
                isValid = false;
            }
    
            if (!isValid) return;

            const submitButton = contactForm.querySelector('button[type="submit"]');
            submitButton.disabled = true;
            submitButton.textContent = 'Enviando...';

            try {
                // API própria, na pasta backend/
                const response = await fetch(contactForm.action, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(Object.fromEntries(new FormData(contactForm))),
                    signal: AbortSignal.timeout(15000)
                });

                if (response.status === 429) {
                    showFormStatus('error', 'Você enviou muitas mensagens seguidas. Aguarde alguns minutos e tente de novo.');
                    return;
                }

                const result = await response.json();

                if (!response.ok || !result.success) {
                    throw new Error(result.message || 'Falha no envio');
                }

                contactForm.reset();
                showFormStatus('success', 'Mensagem enviada com sucesso! Obrigado pelo contato.');
            } catch (error) {
                console.error('Erro ao enviar o formulário:', error);
                showFormStatus('error', 'Não foi possível enviar a mensagem. Tente novamente ou escreva para gustavojacob81@gmail.com.');
            } finally {
                submitButton.disabled = false;
                submitButton.textContent = 'Enviar Mensagem';
            }
        });
    }
    
    // Email validation helper
    function isValidEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }
});